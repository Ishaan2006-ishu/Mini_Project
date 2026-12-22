const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

// Fail closed if invoked outside the network-restricted runner.
assert.equal(process.permission?.has('net'), false, 'Use npm test');
process.env = {
  NODE_ENV: 'test', BCRYPT_SALT_ROUNDS: '4',
  RAZORPAY_KEY_ID: 'fixture', RAZORPAY_KEY_SECRET: 'fixture',
};

const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);
const connect = mock.method(mongoose, 'connect', () => assert.fail('Unexpected connection'));

// Install doubles before controllers import the provider functions.
const mail = mock.method(require('../utils/sendEmail'), 'sendOtpEmail', async () => {});
const question = { questionText: 'Choose A', options: ['A', 'B', 'C', 'D'], correctAnswer: 'A' };
mock.method(require('../services/ai.service'), 'generateMcqQuestions', async () => [question]);
const order = mock.fn(async () => ({ id: 'fixture-order' }));
require.cache[require.resolve('razorpay')] = {
  loaded: true,
  exports: class { orders = { create: order }; },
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
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; },
  };
  await handler({ body, user: { id: 'student' } }, res, err => { throw err; });
  assert.equal(res.data.success, true);
  return res;
}

test('registration sends the synthetic challenge to the fixture mailbox', async t => {
  const Otp = require('../models/Otp');
  const rows = store(t, Otp);
  t.mock.method(require('../models/User'), 'findOne', async () => null);
  t.mock.method(Otp, 'deleteMany', async () => {});
  const email = 'student@example.invalid';
  const res = await invoke(require('../controllers/auth.controller').register,
    { name: 'Student', email, password: 'fixture-only' });
  assert.equal(res.code, 200);
  assert.deepEqual(mail.mock.calls[0].arguments, [email, 'Student', rows[0].otp]);
});

test('practice stores the mocked question under the authenticated owner', async t => {
  const rows = store(t, require('../models/Session'));
  const res = await invoke(require('../controllers/session.controller').startSession,
    { role: 'Developer', difficulty: 'easy', count: 1 });
  assert.equal(res.code, 201);
  assert.equal(rows[0].user, 'student');
  assert.equal(rows[0].questions[0].questionText, question.questionText);
});

test('checkout records a pending synthetic order in minor units', async t => {
  const rows = store(t, require('../models/Transaction'));
  const plan = { planId: 'fixture', name: 'Fixture', price: '12.50' };
  t.mock.method(require('../models/Plan'), 'findOne', async () => plan);
  const res = await invoke(require('../controllers/payment.controller').createOrder, plan);
  assert.equal(res.code, 200);
  assert.equal(order.mock.calls[0].arguments[0].amount, 1250);
  assert.equal(rows[0].razorpayOrderId, 'fixture-order');
  assert.equal(rows[0].status, 'pending');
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
