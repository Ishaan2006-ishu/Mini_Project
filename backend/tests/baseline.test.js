const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

// Fail closed if invoked outside the network-restricted runner.
assert.equal(process.permission?.has('net'), false, 'Use npm test');
process.env = {
  NODE_ENV: 'test', JWT_SECRET: require('node:crypto').randomBytes(32).toString('hex'), BCRYPT_SALT_ROUNDS: '4',
  RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'fixture',
};

const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);
const connect = mock.method(mongoose, 'connect', () => assert.fail('Unexpected connection'));

// Install doubles before controllers import the provider functions.
const mail = mock.method(require('../utils/sendEmail'), 'sendOtpEmail', async () => {});
const question = { questionText: 'Choose A', options: ['A. One', 'B. Two', 'C. Three', 'D. Four'], correctAnswer: 'A', explanation: 'First option.' };
const generate = mock.method(require('../services/ai.service'), 'generateMcqQuestions', async () => [question]);
const order = mock.fn(async input => ({ ...input, id: 'order_fixture', status: 'created' }));
const gateway = { orders: { create: order, fetchPayments: mock.fn(), fetch: mock.fn() }, payments: { fetch: mock.fn() } };
require.cache[require.resolve('razorpay')] = {
  loaded: true,
  exports: class { constructor() { return gateway; } },
};

require('../server');
const app = require('../app');

test('imports leave MongoDB disconnected', () => {
  assert.equal(connect.mock.callCount(), 0);
  assert.equal(mongoose.connection.readyState, 0);
  assert.equal(typeof app.handle, 'function');
});

// Each test owns its in-memory records and restores model methods on exit.
function store(t, model) {
  const rows = [];
  t.mock.method(model, 'create', async row => {
    rows.push(row);
    return { ...row, _id: 'fixture-id' };
  });
  return rows;
}

async function invoke(handler, body) {
  const res = {
    set() {},
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; },
  };
  await handler({ body, user: { id: 'student' } }, res, err => { throw err; });
  assert.equal(res.data.success, true);
  return res;
}

require('./auth.cases')(app, mail);

test('practice stores the mocked question under the authenticated owner', async t => {
  const rows = store(t, require('../models/Session'));
  const res = await invoke(require('../controllers/session.controller').startSession,
    { role: 'Developer', difficulty: 'easy', count: 1 });
  assert.equal(res.code, 201);
  assert.equal(rows[0].user, 'student');
  assert.equal(rows[0].questions[0].questionText, question.questionText);
});

test('checkout records a pending synthetic order in minor units', async t => {
  process.env.DEV_CREDITS = 'true';
  t.after(() => { delete process.env.DEV_CREDITS; });
  const rows = store(t, require('../models/Transaction'));
  const plan = { planId: 'fixture', name: 'Fixture', price: '12.50', period: '/month' };
  plan.version = 'fixture';
  plan.requestKey = 'fixture-order';
  plan.benefits = { kind: 'pack', credits: 10 };
  t.mock.method(require('../services/pricing'), 'catalogue', () => [plan]);
  t.mock.method(require('../models/Transaction'), 'findOne', () => ({ lean: async () => null }));
  const res = await invoke(require('../controllers/payment.controller').createOrder, plan);
  assert.equal(res.code, 200);
  assert.equal(order.mock.calls[0].arguments[0].amount, 1250);
  assert.equal(rows[0].razorpayOrderId, 'order_fixture');
  assert.equal(rows[0].status, 'pending');
});

require('./credits.cases')(generate);
require('./resume.cases')(app);
require('./payment.cases')(app, gateway);
require('./mcq.cases')(app, generate);
require('./interview.cases')(app);

test('shared API error boundary redacts parser, validation and database details', t => {
  const handle = require('../middleware/error.middleware');
  const log = t.mock.method(console, 'error', () => {});
  for (const [properties, expected] of [
    [{ type: 'entity.parse.failed' }, 400], [{ type: 'entity.too.large' }, 413],
    [{ type: 'charset.unsupported' }, 415], [{ name: 'ValidationError' }, 400],
    [{ code: 11000 }, 409], [{ statusCode: 200 }, 500],
  ]) {
    const err = Object.assign(Error('private fixture'), properties);
    const res = {
      status(value) { assert.equal(value, expected); return this; },
      json(body) { assert.equal(body.success, false); assert.doesNotMatch(JSON.stringify(body), /private fixture/); },
    };
    handle(err, { method: 'POST', url: '/private fixture' }, res, assert.fail);
  }
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /private fixture/);
});

test('anonymous API calls stop before protected workflows and are never cacheable', async () => {
  const { IncomingMessage, ServerResponse } = require('node:http');
  for (const [method, path] of [
    ['GET', 'wallet'], ['GET', 'wallet/ledger'], ['POST', 'billing/orders'], ['GET', 'auth/me'], ['GET', 'companies'], ['GET', 'sessions/history'],
    ['POST', 'interview/start'], ['POST', 'payments/create-order'], ['POST', 'sessions/start'],
  ]) {
    const req = new IncomingMessage(new (require('node:net').Socket)());
    req.method = method;
    req.url = '/api/' + path;
    const res = new ServerResponse(req);
    await new Promise((resolve, reject) => {
      res.end = resolve;
      app.handle(req, res, reject);
    });
    assert.equal(res.statusCode, 401, path);
    assert.match(res.getHeader('Cache-Control'), /no-store/);
  }
});

test('protected catalogue rejects anonymous requests before bootstrap', async t => {
  const plans = require('../models/Plan');
  const count = t.mock.method(plans, 'estimatedDocumentCount', () => assert.fail('Unexpected bootstrap'));
  const { IncomingMessage, ServerResponse } = require('node:http');
  const req = new IncomingMessage(new (require('node:net').Socket)());
  req.method = 'GET';
  req.url = '/api/plans';
  const res = new ServerResponse(req);
  const status = await new Promise((resolve, reject) => {
    res.end = () => resolve(res.statusCode);
    app.handle(req, res, reject);
  });
  assert.equal(status, 401);
  assert.equal(count.mock.callCount(), 0);
});
