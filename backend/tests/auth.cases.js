const { test } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Otp = require('../models/Otp');
const Session = require('../models/Session');

const student = '0123456789abcdef01234567';
const password = 'synthetic-only';

module.exports = (app, mail) => {
  // Feed requests into Express directly. No listening server or network transport.
  function request(path, body, { token, ip = '192.0.2.1', method = 'POST' } = {}) {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: ip });
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = '/api/' + path;
    req.body = body;
    if (token) req.headers.authorization = 'Bearer ' + token;
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = data => resolve({ status: res.statusCode, data: JSON.parse(data) });
      app.handle(req, res, reject);
    });
  }

  function fixture(t, label) {
    const email = label + '@example.invalid';
    const slots = new Map();
    const users = [];
    const post = (path, fields = {}, options) =>
      request('auth/' + path, { email, ...fields }, options);
    const register = () => post('register', { name: 'Student', password });
    const lastCode = () => mail.mock.calls.at(-1).arguments[2];

    // Exercise Mongoose casting and update generation above the collection boundary.
    function match(query) {
      const row = slots.get(String(query._id));
      if (!row || query.email !== row.email || query.purpose !== row.purpose) return null;
      if (query.nonce && row.nonce !== query.nonce) return null;
      if (query.createdAt && row.createdAt <= query.createdAt.$gt) return null;
      if (query.attempts && row.attempts >= query.attempts.$lt) return null;
      return row;
    }
    t.mock.method(Otp.collection, 'findOneAndUpdate', async (q, update, opts) => {
      let row = match(q);
      if (!row && !opts.upsert) return null;
      row = { ...(row || q), ...update.$set };
      if (update.$inc) row.attempts += update.$inc.attempts;
      slots.set(String(q._id), row);
      return { ...row };
    });
    const remove = async q => {
      const row = match(q);
      if (row) slots.delete(String(q._id));
      return row;
    };
    t.mock.method(Otp.collection, 'findOneAndDelete', remove);
    t.mock.method(Otp.collection, 'deleteOne', remove);
    t.mock.method(User.collection, 'findOne', async q => users.find(u =>
      q.email ? q.email === u.email : String(q._id) === String(u._id)) || null);
    t.mock.method(User, 'create', async row => users.push(row));
    return { email, post, register, lastCode, slots, users };
  }

  test('registration hashes both secrets and concurrent verification creates one account', async t => {
    const { email, register, lastCode, slots, post, users } = fixture(t, 'signup');
    assert.equal((await register()).status, 200);
    const code = lastCode();
    assert.match(code, /^\d{6}$/);
    const [row] = slots.values();
    assert.equal(row.email, email);
    assert.equal(row.otp, undefined);
    assert.match(row.otpHash, /^[a-f0-9]{64}$/);
    assert.ok(await bcrypt.compare(password, row.password));
    const verify = () => post('verify-otp', { otp: code });
    const results = await Promise.all([verify(), verify()]);
    assert.deepEqual(results.map(r => r.status).sort(), [201, 400]);
    assert.equal(users.length, 1);
    assert.equal(users[0].password, row.password);
    assert.equal((await verify()).status, 400);
    assert.equal((await register()).status, 409);
  });

  test('resend rotates challenge and preserves failed attempts through lockout', async t => {
    const { register, lastCode, slots, post } = fixture(t, 'lockout');
    await register();
    const wrong = () => post('verify-otp', { otp: '000000' });
    const [first] = slots.values();
    await wrong();
    assert.equal((await post('resend-otp')).status, 200);
    const [second] = slots.values();
    assert.notEqual(first.nonce, second.nonce);
    assert.equal(second.attempts, 1);
    await Promise.all(Array.from({ length: 5 }, wrong));
    assert.equal([...slots.values()][0].attempts, 5);
    assert.equal((await post('verify-otp', { otp: lastCode() })).status, 400);
    assert.equal((await post('resend-otp')).status, 400);
  });

  test('expiry is enforced before TTL cleanup and purpose cannot be swapped', async t => {
    const { register, lastCode, slots, post } = fixture(t, 'expired');
    await register();
    const otp = lastCode();
    assert.equal((await post('reset-password', { otp, password })).status, 400);
    const [row] = slots.values();
    row.createdAt = new Date(Date.now() - 600000);
    assert.equal((await post('verify-otp', { otp })).status, 400);
    assert.equal((await post('resend-otp')).status, 400);
    assert.equal(slots.size, 1);
  });

  test('legacy account login, reset privacy, single-use reset and token revocation', async t => {
    const { email, users, slots, post, lastCode } = fixture(t, 'reset');
    const unknown = await post('forgot-password');
    assert.equal(slots.size, 0);
    const user = { _id: student, email, name: 'Student', password: await bcrypt.hash(password, 4) };
    users.push(user);
    const me = token => request('auth/me', null, { token, method: 'GET' });
    const legacy = jwt.sign({ userId: student }, process.env.JWT_SECRET);
    assert.equal((await me(legacy)).status, 200);
    const login = await post('login', { password });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.password, undefined);
    assert.deepEqual(await post('forgot-password'), unknown);
    assert.equal([...slots.values()][0].password, undefined);
    const otp = lastCode();
    t.mock.method(User.collection, 'findOneAndUpdate', async (q, update) => {
      assert.equal(q.email, email);
      user.password = update.$set.password;
      user.tokenVersion = update.$inc.tokenVersion;
      return user;
    });
    const reset = () => post('reset-password', { otp, password: 'new-password' });
    assert.equal((await reset()).status, 200);
    assert.equal((await reset()).status, 400);
    assert.equal((await me(legacy)).status, 401);
    assert.equal((await me(login.data.token)).status, 401);
    assert.equal((await post('login', { password })).status, 401);
    const fresh = await post('login', { password: 'new-password' });
    assert.equal((await me(fresh.data.token)).status, 200);
  });

  test('profile updates and session reads are bound to the authenticated owner', async t => {
    const { users, email } = fixture(t, 'owner');
    users.push({ _id: student, email, name: 'Student' });
    const other = '1123456789abcdef01234567';
    const token = jwt.sign({ id: student }, process.env.JWT_SECRET);
    let target;
    t.mock.method(User.collection, 'findOneAndUpdate', async (q, update) => {
      target = { id: String(q._id), fields: update.$set };
      return users[0];
    });
    const profile = await request('auth/me', { id: other, name: 'New', isPremium: true },
      { method: 'PATCH', token });
    assert.equal(profile.status, 200);
    assert.equal(target.id, student);
    assert.equal(target.fields.isPremium, undefined);
    let filter;
    t.mock.method(Session, 'findOne', async query => { filter = query; return null; });
    const session = await request('sessions/' + other, null, { token, method: 'GET' });
    assert.equal(session.status, 404);
    assert.equal(filter.user, student);
  });

  test('shared send limit counts normalized addresses across IPs and endpoints', async t => {
    const { email, post } = fixture(t, 'quota');
    for (let n = 1; n <= 5; n++) {
      const result = await post('forgot-password', { email: ' ' + email.toUpperCase() + ' ' },
        { ip: '192.0.2.' + n });
      assert.equal(result.status, 200);
    }
    assert.equal((await post('resend-otp')).status, 429);
    assert.equal((await post('login', { email: {} })).status, 400);
  });

  test('login and code checks have separate account budgets across requests', async t => {
    const { post } = fixture(t, 'budgets');
    for (let i = 0; i < 10; i++) {
      assert.equal((await post('login', { password })).status, 401);
      assert.equal((await post('verify-otp', { otp: '000000' })).status, 400);
    }
    assert.equal((await post('login', { password })).status, 429);
    assert.equal((await post('reset-password', { password, otp: '000000' })).status, 429);
  });

  test('invalid, expired and missing-account tokens cannot read a profile', async t => {
    fixture(t, 'absent');
    const expired = jwt.sign({ id: student }, process.env.JWT_SECRET, { expiresIn: -1 });
    const missing = jwt.sign({ _id: student }, process.env.JWT_SECRET);
    for (const token of [undefined, 'invalid', expired, missing]) {
      const result = await request('auth/me', null, { method: 'GET', token });
      assert.equal(result.status, 401);
    }
  });

  test('IP limit counts malformed requests and expires after ten minutes', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    const malformed = () => request('auth/register', {}, { ip: '192.0.2.99' });
    for (let i = 0; i < 30; i++) assert.equal((await malformed()).status, 400);
    assert.equal((await malformed()).status, 429);
    t.mock.timers.tick(600001);
    assert.equal((await malformed()).status, 400);
  });

  test('failed mail delivery removes the challenge and hides provider details', async t => {
    const { register, slots } = fixture(t, 'delivery');
    mail.mock.mockImplementationOnce(async () => { throw Error('private fixture'); });
    const result = await register();
    assert.equal(result.status, 500);
    assert.doesNotMatch(result.data.message, /private fixture/);
    assert.equal(slots.size, 0);
  });
};
