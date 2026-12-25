const { test } = require('node:test');
const assert = require('node:assert/strict');

assert.equal(process.permission?.has('net'), false, 'Use npm test');

test('request context accepts bounded IDs and otherwise generates UUIDs', () => {
  const context = require('../middleware/requestContext');
  let responseHeaders;
  const req = { get: name => name === 'x-request-id' ? 'trusted.request-1' : null };
  const res = { set(name, value) { responseHeaders = { name, value }; } };
  let next = false;
  context(req, res, () => { next = true; });
  assert.equal(next, true);
  assert.equal(req.requestId, 'trusted.request-1');
  assert.equal(responseHeaders.value, 'trusted.request-1');

  const generated = { get: () => 'bad id with spaces' };
  context(generated, { set() {} }, () => {});
  assert.match(generated.requestId, /^[0-9a-f-]{36}$/i);
});

test('API rate limiter rejects after its fixed capacity', () => {
  const limit = require('../middleware/apiRateLimit')(2);
  const req = { path: '/sessions/history', ip: '198.51.100.20' };
  const statuses = [];
  const res = {
    status(code) { statuses.push(code); return this; },
    json() { return this; },
  };
  let calls = 0;
  const next = () => { calls++; };
  limit(req, res, next);
  limit(req, res, next);
  limit(req, res, next);
  assert.equal(calls, 2);
  assert.ok(statuses.includes(429));
});

test('health paths are not counted by API throttling', () => {
  const limit = require('../middleware/apiRateLimit')(1);
  let calls = 0;
  limit({ path: '/health/ready', ip: '198.51.100.21' }, {}, () => { calls++; });
  limit({ path: '/health/live', ip: '198.51.100.21' }, {}, () => { calls++; });
  assert.equal(calls, 2);
});

test('production configuration rejects unsafe or live-payment settings', () => {
  const saved = { ...process.env };
  try {
    process.env.NODE_ENV = 'production';
    process.env.MONGO_URI = 'mongodb://example.test/mockmate';
    process.env.JWT_SECRET = 'x'.repeat(32);
    process.env.CORS_ORIGIN = 'https://app.example.test';
    process.env.TRUST_PROXY = '1';
    delete process.env.RAZORPAY_KEY_ID;
    assert.equal(require('../config/production').validateProduction(), true);

    process.env.CORS_ORIGIN = '*';
    assert.throws(() => require('../config/production').validateProduction(), /explicit HTTPS allowlist/);
  } finally {
    process.env = saved;
  }
});
