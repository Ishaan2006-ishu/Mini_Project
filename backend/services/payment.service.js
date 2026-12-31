const { createHmac, timingSafeEqual } = require('node:crypto');
const Razorpay = require('razorpay');
const pricing = require('./pricing');
const credits = require('./credits');
const { Entitlement } = require('../models/accounting');
const Transaction = require('../models/Transaction');
const PaymentClaim = require('../models/PaymentClaim');


class PaymentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(valid, status, message) {
  if (!valid) throw new PaymentError(status, message);
}

function credentials() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  check(pricing.sandboxCheckout() && key_id?.startsWith('rzp_test_') && key_secret, 503, 'Test checkout is unavailable.');
  return { key_id, key_secret };
}

async function providerCall(operation) {
  try {
    return await operation();
  } catch {
    throw new PaymentError(502, 'Payment provider unavailable. Check your history before retrying.');
  }
}

// Parse the existing catalogue's INR display strings without rounding floats.
function minorUnits(price) {
  if (typeof price !== 'string') return null;
  const match = /^₹?\s*(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(price.trim());
  if (!match) return null;
  const value = Number(match[1].replaceAll(',', '') + (match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

const orderIdValid = id => typeof id === 'string' && /^order_[a-zA-Z0-9]{1,64}$/.test(id);
const paymentIdValid = id => typeof id === 'string' && /^pay_[a-zA-Z0-9]{1,64}$/.test(id);
const hasText = value => typeof value === 'string' && value.trim().length > 0;

function planView(row) {
  return { planId: row.planId, name: row.planName, price: row.planPrice, period: row.planPeriod };
}

function matchesOrder(order, row) {
  return order?.id === row.razorpayOrderId && order.amount === row.amount &&
    order.currency === row.currency && order.receipt === row.receipt &&
    order.notes?.userId === String(row.user) && order.notes?.planId === row.planId;
}

async function createOrder(user, planId, version, requestKey) {
  check(typeof planId === 'string' && /^[a-z0-9-]{1,80}$/.test(planId), 400, 'Invalid plan.');
  const plan = pricing.catalogue().find(item => item.planId === planId);
  check(plan, 404, 'Plan not found.');
  check(version === plan.version, 409, 'Offer changed. Refresh the catalogue.');
  check(typeof requestKey === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(requestKey), 400, 'Missing order key.');
  const keys = credentials();
  const id = pricing.digest(['order', String(user), requestKey]).slice(0, 24);
  const prior = await Transaction.findOne({ _id: id, user }).lean();
  if (prior) {
    check(prior.offerVersion === version && prior.status === 'pending', 409, 'Order key already used.');
    return checkout(prior, keys);
  }
  const amount = minorUnits(plan.price);
  check(amount && hasText(plan.name) && hasText(plan.period), 409, 'Plan unavailable.');
  const snapshot = {
    _id: id, snapshotVersion: 2, benefits: plan.benefits, offerVersion: version, user, receipt: 'mm_' + id, amount, currency: 'INR',
    planId: plan.planId, planName: plan.name, planPrice: plan.price, planPeriod: plan.period,
  };
  const provider = new Razorpay(keys);
  const order = await providerCall(() => provider.orders.create({
    amount, currency: snapshot.currency, receipt: snapshot.receipt,
    notes: { planId: snapshot.planId, userId: String(user) },
  }));
  snapshot.razorpayOrderId = order?.id;
  check(orderIdValid(order?.id) && order.status === 'created' && matchesOrder(order, snapshot),
    502, 'Invalid provider order.');
  const row = await Transaction.create({ ...snapshot, status: 'pending' });
  return checkout(row, keys);
}

function checkout(row, keys) {
  return {
    keyId: keys.key_id, transactionId: row._id, plan: planView(row),
    order: { id: row.razorpayOrderId, amount: row.amount, currency: row.currency },
  };
}

async function ownedSnapshot(user, filter) {
  const row = await Transaction.findOne({ ...filter, user }).lean();
  check(row, 404, 'Transaction not found.');
  check(row.snapshotVersion === 2 && row.benefits &&
    row.offerVersion === pricing.digest([row.planId, row.planName, row.amount, row.benefits]) && orderIdValid(row.razorpayOrderId) &&
    [row.receipt, row.planId, row.planName, row.planPeriod].every(hasText) &&
    row.currency === 'INR' && Number.isSafeInteger(row.amount) && minorUnits(row.planPrice) === row.amount,
    409, 'Transaction requires manual review.');
  return row;
}

function pending(row) {
  check(row.status === 'pending' && row.razorpayPaymentId == null,
    409, 'Transaction is no longer pending.');
}

// Recheck the exact snapshot at write time after the provider round trip.
function pendingFilter(row) {
  const { _id, user, snapshotVersion, receipt, amount, currency, planId, planName,
    planPrice, planPeriod, razorpayOrderId } = row;
  return { _id, user, snapshotVersion, offerVersion: row.offerVersion, receipt, amount, currency, planId, planName,
    planPrice, planPeriod, razorpayOrderId, status: 'pending', razorpayPaymentId: null };
}

async function settle(row, paymentId, recovery = false) {
  // Only DB work belongs in the retriable transaction. No standalone fallback.
  return Transaction.db.transaction(async session => {
    const changed = await Transaction.updateOne({ ...pendingFilter(row), status: recovery ? row.status : 'pending' }, {
      $set: { status: 'success', razorpayPaymentId: paymentId },
    }, { session });
    if (changed.modifiedCount !== 1) {
      const settled = await Transaction.exists({
        _id: row._id, user: row.user, razorpayOrderId: row.razorpayOrderId,
        status: 'success', razorpayPaymentId: paymentId, snapshotVersion: 2,
      }).session(session);
      check(settled, 409, 'Transaction changed during verification.');
      return;
    }
    await PaymentClaim.create([{ _id: paymentId, user: row.user, transaction: row._id }], { session });
    await credits.grant(row, paymentId, session);
  }, { writeConcern: { w: 'majority' } });
}

async function verify(user, body) {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId,
    razorpay_signature: signature } = body || {};
  check(orderIdValid(orderId) && paymentIdValid(paymentId) &&
    typeof signature === 'string' && /^[a-fA-F0-9]{64}$/.test(signature),
    400, 'Invalid payment details.');
  const row = await ownedSnapshot(user.id, { razorpayOrderId: orderId });
  const keys = credentials();
  const expected = createHmac('sha256', keys.key_secret)
    .update(row.razorpayOrderId + '|' + paymentId).digest();
  check(timingSafeEqual(expected, Buffer.from(signature, 'hex')), 400, 'Invalid payment signature.');

  const isPremium = !!user.isPremium;
  if (row.status === 'success') {
    check(row.razorpayPaymentId === paymentId, 409, 'Transaction already settled.');
    // A replay only reads access. It cannot recreate revoked benefits.
  } else {
    pending(row);
    const provider = new Razorpay(keys);
    const [order, payment] = await providerCall(() => Promise.all([
      provider.orders.fetch(row.razorpayOrderId), provider.payments.fetch(paymentId),
    ]));
    verifyEvidence(row, order, payment, paymentId);
    await settle(row, paymentId);
  }
  const active = row.benefits.kind === 'plan' && await Entitlement.exists({
    _id: paymentId, user: user.id, $expr: { $lt: ['$used', '$limit'] }, status: 'active', startsAt: { $lte: new Date() }, expiresAt: { $gt: new Date() },
  });
  return {
    activePlan: !!active,
    message: 'Payment verified successfully',
    payment: { orderId, paymentId, planId: row.planId, transactionId: row._id },
    plan: planView(row),
    user: { name: user.name, email: user.email, isPremium },
  };
}

async function cancel(user, id) {
  check(/^[a-fA-F0-9]{24}$/.test(id), 400, 'Invalid transaction ID.');
  const row = await ownedSnapshot(user, { _id: id });
  pending(row);
  const provider = new Razorpay(credentials());
  const order = await providerCall(() => provider.orders.fetch(row.razorpayOrderId));
  check(matchesOrder(order, row) && order.status === 'created' && order.attempts === 0 &&
    order.amount_paid === 0, 409, 'Payment may be in progress. Check your transaction history.');
  const cancelled = await Transaction.findOneAndUpdate(pendingFilter(row),
    { $set: { status: 'cancelled' } }, { returnDocument: 'after' }).lean();
  check(cancelled, 409, 'Transaction changed during cancellation.');
  return cancelled;
}

function verifyEvidence(row, order, payment, paymentId) {
  check(matchesOrder(order, row) && order.status === 'paid' &&
    order.amount_paid === row.amount && order.amount_due === 0 &&
    payment?.id === paymentId && payment.order_id === row.razorpayOrderId &&
    payment.amount === row.amount && payment.currency === row.currency &&
    payment.status === 'captured' && payment.captured === true &&
    payment.amount_refunded === 0 && payment.refund_status == null,
    409, 'Payment could not be confirmed. Check your transaction history.');
}

module.exports = { PaymentError, createOrder, verify, cancel, credentials, providerCall, ownedSnapshot,
  verifyEvidence, settle, matchesOrder, paymentIdValid, orderIdValid, check };
