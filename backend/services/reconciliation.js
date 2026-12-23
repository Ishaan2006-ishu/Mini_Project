const { createHmac, timingSafeEqual, createHash } = require('node:crypto');
const Razorpay = require('razorpay');
const Transaction = require('../models/Transaction');
const { WebhookEvent } = require('../models/accounting');
const credits = require('./credits');
const payments = require('./payment.service');
const { check, providerCall, matchesOrder, paymentIdValid, orderIdValid } = payments;

async function refund(row, payment) {
  const full = payment.status === 'refunded' && payment.amount_refunded === row.amount;
  if (full && row.status === 'success') {
    try {
      await credits.atomic(async session => {
        const changed = await Transaction.updateOne({ _id: row._id, user: row.user, status: 'success',
          razorpayPaymentId: payment.id, offerVersion: row.offerVersion },
        { $set: { status: 'refunded', reviewRequired: false } }, { session });
        if (changed.modifiedCount) await credits.reverse(row, session);
      });
      return 'refunded';
    } catch (error) {
      // A spent pack or missing entitlement needs operator review, never a negative balance.
      if (!(error instanceof credits.CreditError)) throw error;
    }
  }
  const fields = full && row.status !== 'success' ? { status: 'refunded' } : { reviewRequired: true };
  const result = await Transaction.updateOne({ _id: row._id, status: row.status }, { $set: fields });
  check(result.matchedCount === 1, 409, 'Recheck refund.');
  return fields.status || 'review';
}

// Browser callbacks, signed notifications and manual repair all use provider evidence.
async function reconcile(filter, actor, hint) {
  const found = await Transaction.findOne(filter).lean();
  check(found, 404, 'Unknown transaction.');
  const row = await payments.ownedSnapshot(found.user, { _id: found._id });
  if (row.status === 'refunded') return row.status;
  const provider = new Razorpay(payments.credentials());
  const order = await providerCall(() => provider.orders.fetch(row.razorpayOrderId));
  check(matchesOrder(order, row), 409, 'Order mismatch.');
  const id = row.razorpayPaymentId || hint;
  let payment;
  if (id) {
    check(paymentIdValid(id), 400, 'Invalid payment.');
    payment = await providerCall(() => provider.payments.fetch(id));
    check(payment?.id === id, 409, 'Payment mismatch.');
  } else {
    const page = await providerCall(() => provider.orders.fetchPayments(order.id));
    payment = page.items?.find(item => item.captured || item.status === 'refunded') ||
      page.items?.find(item => item.status === 'failed');
    if (!payment && order.status === 'expired' && row.status === 'pending') {
      const changed = await Transaction.updateOne({ _id: row._id, status: 'pending' },
        { $set: { status: 'expired', reconciledAt: new Date(), reconciledBy: actor } });
      check(changed.modifiedCount === 1, 409, 'Recheck order.');
      return 'expired';
    }
    if (!payment) return row.status;
  }
  check(paymentIdValid(payment.id) && payment.order_id === order.id &&
    payment.amount === row.amount && payment.currency === row.currency, 409, 'Payment mismatch.');
  let outcome = row.status;
  if (payment.amount_refunded > 0 || payment.status === 'refunded') {
    outcome = await refund(row, payment);
  } else if (payment.status === 'failed' && row.status === 'pending' && order.status !== 'paid') {
    await Transaction.updateOne({ _id: row._id, status: 'pending' }, { $set: { status: 'failed' } });
    outcome = 'failed';
  } else if (payment.status === 'captured') {
    payments.verifyEvidence(row, order, payment, payment.id);
    if (row.status !== 'success') await payments.settle(row, payment.id, true);
    outcome = 'success';
  }
  await Transaction.updateOne({ _id: row._id }, { $set: {
    reconciledAt: new Date(), reconciledBy: actor,
  } });
  return outcome;
}

async function webhook(raw, signature, eventId) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  payments.credentials();
  check(secret && Buffer.isBuffer(raw) && /^[a-f0-9]{64}$/i.test(signature || '') &&
    /^[a-z0-9_-]{1,128}$/i.test(eventId || ''), 400, 'Invalid webhook.');
  const expected = createHmac('sha256', secret).update(raw).digest();
  check(timingSafeEqual(expected, Buffer.from(signature, 'hex')), 400, 'Invalid webhook.');
  const digest = createHash('sha256').update(raw).digest('hex');
  const prior = await WebhookEvent.findById(eventId).lean();
  if (prior) {
    check(prior.digest === digest, 409, 'Event ID conflict.');
    if (prior.outcome) return { outcome: prior.outcome };
  }
  let event;
  try { event = JSON.parse(raw.toString()); } catch { check(false, 400, 'Malformed event.'); }
  if (!['payment.captured', 'payment.failed', 'order.paid', 'refund.processed'].includes(event?.event)) {
    return { outcome: 'ignored' };
  }
  const entity = event.payload?.payment?.entity;
  const paymentId = entity?.id || event.payload?.refund?.entity?.payment_id;
  let orderId = entity?.order_id || event.payload?.order?.entity?.id;
  check(orderIdValid(orderId) || paymentIdValid(paymentId), 400, 'Missing reference.');
  if (!orderIdValid(orderId)) {
    const provider = new Razorpay(payments.credentials());
    const evidence = await providerCall(() => provider.payments.fetch(paymentId));
    check(evidence?.id === paymentId && orderIdValid(evidence.order_id), 409, 'Payment mismatch.');
    orderId = evidence.order_id;
  }
  // Bind each event ID to exactly one signed payload before it can cause any writes.
  await WebhookEvent.updateOne({ _id: eventId, digest },
    { $setOnInsert: { orderId } }, { upsert: true });
  const filter = { razorpayOrderId: orderId };
  const outcome = await reconcile(filter, 'webhook', paymentId);
  if (event.event === 'refund.processed') check(['refunded', 'review'].includes(outcome), 409, 'Refund pending.');
  if (['order.paid', 'payment.captured'].includes(event.event)) {
    check(['success', 'refunded', 'review'].includes(outcome), 409, 'Capture pending.');
  }
  // Mark after commit. If delivery crashes in this gap the payment claim still prevents double grants.
  await WebhookEvent.updateOne({ _id: eventId, digest },
    { $set: { outcome } });
  return { outcome };
}
module.exports = { reconcile, webhook };
