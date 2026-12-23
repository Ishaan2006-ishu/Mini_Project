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
  function request(path, body, { token, cookie, origin, ip = '192.0.2.1', method = 'POST' } = {}) {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: ip });
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = '/api/' + path;
    req.body = body;
    if (origin) req.headers.origin = origin;
    if (cookie) req.headers.cookie = cookie;
    if (token) req.headers.authorization = 'Bearer ' + token;
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = data => resolve({ status: res.statusCode, cookie: res.getHeader('set-cookie'), data: JSON.parse(data) });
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
      q.email ? q.email === u.email : q.googleSub ? q.googleSub === u.googleSub : String(q._id) === String(u._id)) || null);
    t.mock.method(User, 'create', async row => {
      const user = { ...row, _id: student };
      users.push(user);
      return user;
    });
    function updateUser(q, update) {
      const user = users.find(u => q.email ? q.email === u.email : String(q._id) === String(u._id));
      if (!user || (q.refreshFamily && user.refreshFamily !== q.refreshFamily) ||
          (q.refreshHash && user.refreshHash !== q.refreshHash) ||
          (q.refreshExpires && !(user.refreshExpires > q.refreshExpires.$gt)) ||
          (q.deletionRequestedAt === null && user.deletionRequestedAt)) return null;
      Object.assign(user, update.$set);
      for (const key of Object.keys(update.$unset || {})) delete user[key];
      if (update.$inc) user.tokenVersion = (user.tokenVersion || 0) + update.$inc.tokenVersion;
      return { ...user };
    }
    t.mock.method(User.collection, 'findOneAndUpdate', updateUser);
    t.mock.method(User.collection, 'updateOne', updateUser);
    return { email, post, register, lastCode, slots, users };
  }

  require('./identity.cases')({ fixture, request, student, password });

  test('signup creates a hashed account and allows immediate login without mail', async t => {
    const { register, post, users, slots } = fixture(t, 'signup');
    const before = mail.mock.callCount();
    const response = await register();
    assert.equal(response.status, 201);
    assert.equal(response.data.password, undefined);
    assert.ok(await bcrypt.compare(password, users[0].password));
    assert.equal((await post('login', { password })).status, 200);
    assert.equal((await register()).status, 409);
    assert.equal(users.length, 1);
    assert.equal(slots.size, 0);
    assert.equal(mail.mock.callCount(), before);
  });

  test('reset codes lock after five incorrect attempts', async t => {
    const { register, lastCode, slots, post } = fixture(t, 'lockout');
    await register();
    await post('forgot-password');
    const wrong = () => post('reset-password', { otp: '000000', password });
    await Promise.all(Array.from({ length: 5 }, wrong));
    assert.equal([...slots.values()][0].attempts, 5);
    assert.equal((await post('reset-password', { otp: lastCode(), password })).status, 400);
  });

  test('reset expiry is enforced before TTL cleanup', async t => {
    const { register, lastCode, slots, post } = fixture(t, 'expired');
    await register();
    await post('forgot-password');
    const [row] = slots.values();
    assert.match(row.otpHash, /^[a-f0-9]{64}$/);
    row.createdAt = new Date(Date.now() - 600000);
    assert.equal((await post('reset-password', { otp: lastCode(), password })).status, 400);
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
    assert.equal((await post('register', { name: 'Student', password })).status, 429);
    assert.equal((await post('login', { email: {} })).status, 400);
  });

  test('login and code checks have separate account budgets across requests', async t => {
    const { post } = fixture(t, 'budgets');
    for (let i = 0; i < 10; i++) {
      assert.equal((await post('login', { password })).status, 401);
      assert.equal((await post('reset-password', { password, otp: '000000' })).status, 400);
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
    const { register, slots, post } = fixture(t, 'delivery');
    await register();
    mail.mock.mockImplementationOnce(async () => { throw Error('private fixture'); });
    const result = await post('forgot-password');
    assert.equal(result.status, 500);
    assert.doesNotMatch(result.data.message, /private fixture/);
    assert.equal(slots.size, 0);
  });
};
