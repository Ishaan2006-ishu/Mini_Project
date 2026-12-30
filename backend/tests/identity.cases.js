const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const google = require('../services/googleIdentity');
const User = require('../models/User');
const origin = 'http://localhost:3000';

module.exports = ({ fixture, request, student, password }) => {
  const cookieCall = (path, cookie, from = origin) =>
    request('auth/' + path, {}, { cookie: cookie.split(';')[0], origin: from });
  const me = token => request('auth/me', null, { method: 'GET', token });

  test('refresh rotates once, rejects foreign origins and revokes a replayed family', async t => {
    const { register, post, users } = fixture(t, 'rotate');
    await register();
    assert.equal(users[0].welcomeEligible, true);
    const login = await post('login', { password });
    assert.ok(login.cookie.includes("HttpOnly"));
    assert.ok(login.cookie.includes("SameSite=Lax"));
    const access = jwt.decode(login.data.token);
    assert.equal(access.exp - access.iat, 900);
    assert.equal((await me(login.cookie.split(';')[0].split('=')[1])).status, 401);
    assert.equal((await cookieCall('refresh', login.cookie, 'https://other.invalid')).status, 403);
    const previous = users[0].refreshHash;
    const rotated = await cookieCall('refresh', login.cookie);
    assert.equal(rotated.status, 200);
    assert.notEqual(previous, users[0].refreshHash);
    assert.equal((await cookieCall('refresh', login.cookie)).status, 401);
    assert.equal((await me(rotated.data.token)).status, 401);
    assert.equal((await cookieCall('refresh', rotated.cookie)).status, 401);
  });

  test('logout and explicit expiry prevent refresh', async t => {
    const { register, post, users } = fixture(t, 'logout');
    await register();
    const first = await post('login', { password });
    assert.equal((await cookieCall('logout', first.cookie)).status, 200);
    assert.equal((await me(first.data.token)).status, 401);
    assert.equal((await cookieCall('refresh', first.cookie)).status, 401);
    const second = await post('login', { password });
    users[0].refreshExpires = new Date(0);
    assert.equal((await cookieCall('refresh', second.cookie)).status, 401);
    const third = await post('login', { password });
    assert.equal((await post('logout', {}, { token: third.data.token, origin })).status, 200);
    assert.equal((await me(third.data.token)).status, 401);
  });

  test('Google activation requires unique email and sparse subject indexes', async t => {
    process.env.GOOGLE_CLIENT_ID = 'fixture';
    t.after(() => { delete process.env.GOOGLE_CLIENT_ID; });
    const indexes = [{ key: { email: 1 }, unique: true }];
    t.mock.method(User.collection, 'indexes', async () => indexes);
    assert.equal(await google.ready(), false);
    indexes.push({ key: { googleSub: 1 }, unique: true, sparse: true });
    assert.equal(await google.ready(), true);
  });

  test('Google adapter rejects wrong audience, issuer, expiry and unverified claims', async t => {
    const { OAuth2Client } = require('google-auth-library');
    process.env.GOOGLE_CLIENT_ID = 'fixture';
    t.after(() => { delete process.env.GOOGLE_CLIENT_ID; });
    const good = { aud: 'fixture', iss: 'accounts.google.com', sub: 'subject', email_verified: true,
      exp: Date.now() / 1000 + 600, email: 'Student@example.invalid' };
    let claims = good;
    t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => claims }));
    assert.equal((await google.verify('fixture')).email, 'student@example.invalid');
    for (const change of [{ aud: 'other' }, { iss: 'other' }, { exp: 1 }, { email_verified: false }]) {
      claims = { ...good, ...change };
      assert.equal(await google.verify('fixture'), null);
    }
  });

  test('verified Google email alone cannot claim a password account', async t => {
    const { register, post, email, users } = fixture(t, 'link');
    await register();
    const token = (await post('login', { password })).data.token;
    t.mock.method(google, 'ready', async () => true);
    t.mock.method(google, 'verify', async credential => credential === 'valid' ?
      { googleSub: 'subject', email, name: 'Student' } : null);
    assert.equal((await post('google', { credential: 'invalid' })).status, 401);
    assert.equal((await post('google', { credential: 'valid' })).status, 409);
    const link = { link: true, credential: 'valid', password };
    assert.equal((await post('google', link)).status, 401);
    assert.equal((await post('google', { ...link, password: 'wrong' }, { token })).status, 403);
    assert.equal((await post('google', link, { token })).data.user.googleLinked, true);
    assert.equal((await post('google', { credential: 'valid' })).status, 200);
    assert.equal(users.length, 1);
  });

  test('new Google identity creates a student without a usable password', async t => {
    const { post, email, users } = fixture(t, 'google');
    t.mock.method(google, 'ready', async () => true);
    t.mock.method(google, 'verify', async () => ({ googleSub: 'new', email, name: 'Student' }));
    const result = await post('google', { credential: 'valid', role: 'admin' });
    assert.equal(users[0].welcomeEligible, true);
    assert.equal(result.data.user.role, 'student');
    assert.equal((await post('login', { password })).status, 401);
  });

  test('profile allowlist, validation and admin permissions use stored account role', async t => {
    const { register, users } = fixture(t, 'profile');
    await register();
    const token = jwt.sign({ id: student, role: 'admin' }, process.env.JWT_SECRET);
    const patch = fields => request('auth/me', fields, { method: 'PATCH', token });
    for (const invalid of [{ targetDate: '2026-02-30' }, { graduationYear: -1 },
      { skills: [{}] }, { role: 'admin' }]) assert.equal((await patch(invalid)).status, 400);
    const saved = await patch({ role: 'admin', name: 'New Name', education: 'BSc',
      skills: ['JS', 'JS'], targetCompany: 'Fixture', targetRole: 'Engineer',
      college: 'College', graduationYear: 2027, preparationGoals: 'Practice', onboarded: true });
    assert.deepEqual(saved.data.user.skills, ['JS']);
    assert.equal(saved.data.user.role, 'student');
    const admin = () => request('admin/users/' + student, null, { method: 'GET', token });
    assert.equal((await admin()).status, 403);
    users[0].role = 'admin';
    assert.equal((await admin()).status, 200);
  });

  test('export scopes projections to owner and deletion request is confirmed and idempotent', async t => {
    const { register, post, users } = fixture(t, 'privacy');
    await register();
    const token = (await post('login', { password })).data.token;
    for (const model of [require('../models/Session'), require('../models/Transaction'), require('../models/ResumeAsset')]) {
      t.mock.method(model.collection, 'find', (filter, options) => {
        assert.equal(String(filter.user), student);
        assert.doesNotMatch(JSON.stringify(options.projection), /signature|correctAnswer|requestKey/i);
        return { toArray: async () => [] };
      });
    }
    t.mock.method(require('../models/PrepPlan'), 'findOne', filter => {
      assert.equal(String(filter.user), student);
      return { select() { return this; }, lean: async () => null };
    });
    const result = await post('me/export', { user: 'someone-else' }, { token });
    assert.equal(result.data.profile.id, student);
    assert.doesNotMatch(JSON.stringify(result.data), /refresh|password|googleSub|tokenVersion/);
    assert.equal((await post('me/delete-request', {}, { token })).status, 400);
    const send = () => post('me/delete-request', { confirm: true }, { token });
    const first = await send();
    assert.equal(first.status, 202);
    assert.ok(first.data.user.deletionRequestedAt);
    assert.deepEqual(await send(), first);
    assert.equal(users.length, 1);
  });
};
