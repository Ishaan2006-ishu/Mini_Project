const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const pricing = require('../services/pricing');
const { Entitlement, WebhookEvent } = require('../models/accounting');
const PaymentClaim = require('../models/PaymentClaim');

const owner = '0123456789abcdef01234567';
const other = '0123456789abcdef01234568';
const transactionId = pricing.digest(['order', owner, 'fixture-order']).slice(0, 24);

function callback(orderId = 'order_fixture', paymentId = 'pay_fixture') {
  return {
    razorpay_order_id: orderId, razorpay_payment_id: paymentId,
    razorpay_signature: createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(orderId + '|' + paymentId).digest('hex'),
  };
}

module.exports = (app, gateway) => {
  function request(route, body, user = owner) {
    const req = new IncomingMessage(new Socket());
    req.url = route.startsWith('/') ? route : '/api/payments/' + route;
    req.method = body ? 'POST' : 'GET';
    req.body = body;
    if (user) req.headers.authorization = 'Bearer ' + jwt.sign({ id: user }, process.env.JWT_SECRET);
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = data => resolve({ status: res.statusCode, body: JSON.parse(data) });
      app.handle(req, res, () => resolve({ status: 404 }));
      res.on('error', reject);
    });
  }

  async function fixture(t) {
    process.env.DEV_CREDITS = 'true';
    t.after(() => { delete process.env.DEV_CREDITS; });
    const state = { premium: false, grants: 0, claims: [], rows: [] };
    const plan = { planId: 'basic', price: '₹4,999', name: 'Basic', period: '/year' };
    function find(filter) {
      return state.rows.find(record => Object.entries(filter).every(([key, value]) =>
        value === null ? record[key] == null : String(record[key]) === String(value)));
    }
    t.mock.method(Transaction.collection, 'findOne', async filter => {
      const found = find(filter);
      return found ? { ...found } : null;
    });
    plan.benefits = { kind: 'plan', days: 30, activity: 'mcq', limit: 10 };
    plan.version = pricing.digest([plan.planId, plan.name, 499900, plan.benefits]);
    t.mock.method(pricing, 'catalogue', () => [plan]);
    t.mock.method(User.collection, 'findOne', async q => ({
      _id: q._id, name: 'Fixture', isPremium: false, email: 'student@example.invalid',
    }));
    t.mock.method(Transaction, 'create', async fields => {
      const row = { ...fields };
      state.rows.push(row);
      return row;
    });
    const created = await request('create-order', {
      version: plan.version, requestKey: 'fixture-order', planId: 'basic', amount: 1, currency: 'USD', user: other, price: '1',
    });
    assert.equal(created.status, 200);
    const [row] = state.rows;
    const order = {
      ...gateway.orders.create.mock.calls.at(-1).arguments[0],
      id: row.razorpayOrderId, status: 'paid', amount_paid: row.amount, amount_due: 0, attempts: 1,
    };
    const payment = {
      id: 'pay_fixture', order_id: order.id, amount: row.amount, currency: row.currency,
      status: 'captured', captured: true, amount_refunded: 0, refund_status: null,
    };
    gateway.orders.fetch.mock.mockImplementation(async () => order);
    gateway.payments.fetch.mock.mockImplementation(async () => payment);

    t.mock.method(Transaction.collection, 'find', filter => ({
      toArray: async () => state.rows.filter(item => item.user === String(filter.user)),
    }));
    t.mock.method(Transaction.collection, 'findOneAndUpdate', async (filter, update) => {
      const found = find(filter);
      return found ? Object.assign(found, update.$set) : null;
    });

    // Serialize isolated sessions and roll back their writes on error. This
    // tests application preconditions and session plumbing, not MongoDB itself.
    let queue = Promise.resolve();
    let active;
    t.mock.method(Transaction.db, 'transaction', work => {
      const run = queue.then(async () => {
        const before = structuredClone(state);
        active = new class TestSession { inTransaction() { return true; } }();
        try {
          return await work(active);
        } catch (err) {
          Object.assign(state, before);
          throw err;
        } finally {
          active = null;
        }
      });
      queue = run.catch(() => {});
      return run;
    });
    t.mock.method(Transaction.collection, 'updateOne', async (filter, update, opts) => {
      if (['refunded', 'success'].includes(update.$set.status)) assert.ok(active && opts.session === active);
      const found = find(filter);
      if (!found) return { modifiedCount: 0 };
      Object.assign(found, update.$set);
      return { matchedCount: 1, modifiedCount: 1 };
    });
    t.mock.method(PaymentClaim, 'create', async ([claim], opts) => {
      assert.ok(active && opts.session === active);
      assert.equal(claim.user, owner);
      if (state.claims.includes(claim._id)) throw Object.assign(new Error(), { code: 11000 });
      state.claims.push(claim._id);
    });
    t.mock.method(Entitlement, 'exists', async () => state.premium);
    t.mock.method(Entitlement, 'create', async ([grant], opts) => {
      assert.ok(active && opts.session === active);
      assert.equal(String(grant.user), owner);
      state.grants++;
      state.premium = true;
      return { matchedCount: 1 };
    });
    return { state, row, plan, order, payment, created };
  }

  test('pending checkout reuses a stable order key and rejects stale versions', async t => {
    const { plan, created } = await fixture(t);
    const calls = gateway.orders.create.mock.callCount();
    const body = { planId: plan.planId, version: plan.version, requestKey: 'fixture-order' };
    const retry = await request('/api/billing/orders', body);
    assert.equal(retry.status, 200);
    assert.deepEqual(retry.body.order, created.body.order);
    assert.equal((await request('/api/billing/orders', { ...body, version: 'old' })).status, 409);
    assert.equal(gateway.orders.create.mock.callCount(), calls);
  });

  test('student cannot reconcile or refund, disabled metering stops provider access', async t => {
    await fixture(t);
    assert.equal((await request('/api/admin/payments/' + transactionId + '/reconcile', {})).status, 403);
    assert.equal((await request('/api/admin/credits/adjust', {})).status, 403);
    process.env.DEV_CREDITS = 'false';
    assert.equal((await verify()).status, 503);
  });

  test('reconcile checks order payments and flags partial refunds without a second grant', async t => {
    const { row, payment, state } = await fixture(t);
    const { reconcile } = require('../services/reconciliation');
    gateway.orders.fetchPayments.mock.mockImplementationOnce(async () => ({ items: [payment] }));
    assert.equal(await reconcile({ _id: row._id }, 'admin'), 'success');
    payment.amount_refunded = 1;
    assert.equal(await reconcile({ _id: row._id }, 'admin'), 'review');
    assert.ok(row.reviewRequired);
    assert.equal(state.grants, 1);
  });

  test('signed webhook recovers a closed checkout, rejects tampering and deduplicates callbacks', async t => {
    const { state, row, payment } = await fixture(t);
    const { webhook, reconcile } = require('../services/reconciliation');
    const events = new Map();
    t.mock.method(WebhookEvent, 'findById', id => ({ lean: async () => events.get(id) }));
    t.mock.method(WebhookEvent, 'updateOne', async (filter, op) => events.set(filter._id, { ...filter, ...op.$setOnInsert, ...op.$set }));
    process.env.RAZORPAY_WEBHOOK_SECRET = 'fixture';
    t.after(() => { delete process.env.RAZORPAY_WEBHOOK_SECRET; });
    const raw = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } }));
    const sign = body => createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
    await assert.rejects(webhook(raw, '0'.repeat(64), 'evt'), /Invalid webhook/);
    row.status = 'cancelled';
    for (const id of ['evt', 'evt', 'retry']) assert.equal((await webhook(raw, sign(raw), id)).outcome, 'success');
    const otherBody = Buffer.from('{}');
    await assert.rejects(webhook(otherBody, sign(otherBody), 'evt'), /conflict/);
    assert.equal((await verify()).status, 200);
    assert.equal(state.grants, 1);
    payment.status = 'refunded';
    payment.amount_refunded = row.amount;
    t.mock.method(Entitlement, 'updateOne', async (filter, op, opts) => {
      assert.ok(opts.session);
      assert.equal(op.$set.status, 'revoked');
      return { modifiedCount: 1 };
    });
    assert.equal(await reconcile({ _id: row._id }, 'admin'), 'refunded');
    assert.equal((await verify()).status, 409);
    assert.equal(state.grants, 1);
  });

  const verify = (body = callback(), user) => request('verify', body, user);
  const cancel = user => request('cancel-transaction/' + transactionId, {}, user);

  test('malformed offers, non-test credentials and invalid provider orders fail closed', async t => {
    const { plan, state } = await fixture(t);
    const create = () => request('create-order', { planId: 'basic', version: plan.version, requestKey: 'another-order' });
    const calls = gateway.orders.create.mock.callCount();
    assert.equal((await request('create-order', { planId: { $ne: null } })).status, 400);
    plan.price = '-100';
    assert.equal((await create()).status, 409);
    plan.price = '100';
    const original = process.env.RAZORPAY_KEY_ID;
    try {
      process.env.RAZORPAY_KEY_ID = 'not-test-mode';
      assert.equal((await create()).status, 503);
    } finally {
      process.env.RAZORPAY_KEY_ID = original;
    }
    assert.equal(gateway.orders.create.mock.callCount(), calls);
    gateway.orders.create.mock.mockImplementationOnce(async input =>
      ({ ...input, id: 'order_wrong', status: 'created', amount: 1 }));
    assert.equal((await create()).status, 502);
    assert.equal(state.rows.length, 1);
  });

  test('failed and incomplete snapshots cannot be settled or cancelled', async t => {
    const { row, state } = await fixture(t);
    row.status = 'failed';
    assert.equal((await verify()).status, 409);
    assert.equal((await cancel()).status, 409);
    row.status = 'pending';
    delete row.receipt;
    assert.equal((await verify()).status, 409);
    assert.equal((await cancel()).status, 409);
    assert.equal(state.grants, 0);
  });

  test('unavailable transaction support never falls back to separate writes', async t => {
    const { state } = await fixture(t);
    Transaction.db.transaction.mock.mockImplementationOnce(async () => { throw Error('unsupported'); });
    assert.equal((await verify()).status, 503);
    assert.equal(state.rows[0].status, 'pending');
    assert.equal(state.grants, 0);
    assert.deepEqual(state.claims, []);
  });

  test('replay cannot restore premium access removed after the original purchase', async t => {
    const { state } = await fixture(t);
    assert.equal((await verify()).status, 200);
    state.premium = false;
    const result = await verify();
    assert.equal(result.status, 200);
    assert.equal(result.body.activePlan, false);
    assert.equal(state.grants, 1);
  });

  test('server controls immutable order fields and uses the original plan on verification', async t => {
    const { row, plan, created, state } = await fixture(t);
    assert.equal(row.user, owner);
    assert.equal(row.amount, 499900);
    assert.equal(row.currency, 'INR');
    assert.deepEqual(created.body.order, { id: 'order_fixture', amount: 499900, currency: 'INR' });
    const stored = Transaction.hydrate(row);
    stored.amount = 1;
    stored.user = other;
    stored.planId = 'other';
    assert.equal(stored.amount, row.amount);
    assert.equal(String(stored.user), owner);
    assert.equal(stored.planId, row.planId);
    plan.price = '1';
    const result = await verify({ ...callback(), planId: 'other', user: other, amount: 1 });
    assert.equal(result.status, 200);
    assert.equal(result.body.plan.price, '₹4,999');
    assert.equal(result.body.payment.planId, 'basic');
    assert.equal(result.body.user.isPremium, false);
    assert.equal(result.body.activePlan, true);
    assert.equal(state.premium, true);
    assert.equal(row.razorpaySignature, undefined);
  });

  test('payment routes reject anonymous and cross-account operations before provider access', async t => {
    const { row } = await fixture(t);
    const calls = gateway.orders.fetch.mock.callCount();
    assert.equal((await verify(callback(), null)).status, 401);
    assert.equal((await verify(callback(), other)).status, 404);
    assert.equal((await cancel(other)).status, 404);
    assert.deepEqual((await request('transaction-history', null, other)).body.transactions, []);
    assert.equal((await request('debug')).status, 404);
    assert.equal(gateway.orders.fetch.mock.callCount(), calls);
    assert.equal(row.status, 'pending');
  });

  test('invalid signatures and malformed IDs cannot mutate a pending or completed order', async t => {
    const { row, state } = await fixture(t);
    const bad = { ...callback(), razorpay_signature: '0'.repeat(64) };
    const calls = gateway.payments.fetch.mock.callCount();
    assert.equal((await verify(bad)).status, 400);
    assert.equal((await verify({ ...bad, razorpay_order_id: {} })).status, 400);
    assert.equal((await verify(callback('order_unknown'))).status, 404);
    assert.equal(gateway.payments.fetch.mock.callCount(), calls);
    assert.equal(row.status, 'pending');
    assert.equal((await verify()).status, 200);
    assert.equal((await verify(bad)).status, 400);
    assert.equal((await verify(callback('order_fixture', 'pay_other'))).status, 409);
    assert.equal((await cancel()).status, 409);
    assert.equal(row.status, 'success');
    assert.equal(state.grants, 1);
  });

  for (const [label, target, patch] of [
    ['amount', 'payment', { amount: 1 }],
    ['currency', 'payment', { currency: 'USD' }],
    ['payment reference', 'payment', { id: 'pay_wrong' }],
    ['order reference', 'payment', { order_id: 'order_wrong' }],
    ['authorized only', 'payment', { status: 'authorized', captured: false }],
    ['refund', 'payment', { amount_refunded: 1 }],
    ['order total', 'order', { amount_paid: 1 }],
    ['order status', 'order', { status: 'attempted' }],
    ['receipt', 'order', { receipt: 'unrelated' }],
    ['provider ownership', 'order', { notes: { planId: 'basic', userId: other } }],
  ]) {
    test('rejects inconsistent provider evidence: ' + label, async t => {
      const data = await fixture(t);
      Object.assign(data[target], patch);
      assert.equal((await verify()).status, 409);
      assert.equal(data.row.status, 'pending');
      assert.equal(data.state.grants, 0);
    });
  }

  test('concurrent verification and subsequent replay grant once', async t => {
    const { state } = await fixture(t);
    const results = await Promise.all([verify(), verify(), verify()]);
    assert.deepEqual(results.map(r => r.status), [200, 200, 200]);
    const calls = gateway.payments.fetch.mock.callCount();
    assert.equal((await verify()).status, 200);
    assert.equal(gateway.payments.fetch.mock.callCount(), calls);
    assert.deepEqual(state.claims, ['pay_fixture']);
    assert.equal(state.grants, 1);
  });

  test('provider failure is sanitized and leaves verification retryable', async t => {
    const { state } = await fixture(t);
    gateway.payments.fetch.mock.mockImplementationOnce(async () => { throw Error('private detail'); });
    const result = await verify();
    assert.equal(result.status, 502);
    assert.doesNotMatch(JSON.stringify(result.body), /private detail/);
    assert.equal(state.rows[0].status, 'pending');
    assert.equal((await verify()).status, 200);
  });

  test('duplicate payment claim and account write failure roll back the simulated settlement', async t => {
    const { state } = await fixture(t);
    state.claims.push('pay_fixture');
    assert.equal((await verify()).status, 409);
    assert.equal(state.rows[0].status, 'pending');
    state.claims.length = 0;
    Entitlement.create.mock.mockImplementationOnce(async () => { throw Error('private failure'); });
    assert.equal((await verify()).status, 503);
    assert.equal(state.rows[0].status, 'pending');
    assert.deepEqual(state.claims, []);
    assert.equal(state.premium, false);
    assert.equal((await verify()).status, 200);
  });

  test('legacy history is readable, sanitized and cannot authorize a grant', async t => {
    const { row, state } = await fixture(t);
    delete row.snapshotVersion;
    delete row.currency;
    row.razorpaySignature = 'private';
    row.errorMessage = 'private';
    assert.equal((await verify()).status, 409);
    assert.equal((await cancel()).status, 409);
    row.status = 'success';
    assert.equal((await verify()).status, 409);
    const history = await request('transaction-history');
    assert.equal(history.body.transactions[0].status, 'success');
    assert.equal(history.body.transactions[0].currency, undefined);
    assert.doesNotMatch(JSON.stringify(history.body), /private|receipt|user|Signature/);
    assert.equal(state.grants, 0);
  });

  test('only unattempted pending orders can be cancelled and stale verification loses the race', async t => {
    const { order, row, state } = await fixture(t);
    assert.equal((await cancel()).status, 409);
    const paid = { ...order };
    Object.assign(order, { status: 'created', attempts: 0, amount_paid: 0 });
    gateway.orders.fetch.mock.mockImplementationOnce(async () => {
      assert.equal((await cancel()).status, 200);
      return paid;
    });
    assert.equal((await verify()).status, 409);
    assert.equal(row.status, 'cancelled');
    assert.equal((await verify()).status, 409);
    assert.equal(state.grants, 0);
  });
};
