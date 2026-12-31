const { test } = require('node:test');
const assert = require('node:assert/strict');
const credits = require('../services/credits');
const pricing = require('../services/pricing');
const { Wallet, Entitlement, CreditReservation, LedgerEntry } = require('../models/accounting');
const user = '0123456789abcdef01234567';
const student = { id: user, role: 'student', googleSub: 'fixture' };

function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$expr') return row.used < row.limit;
    if (value.$gte !== undefined) return row[key] >= value.$gte;
    if (value.$lte !== undefined) return row[key] <= value.$lte;
    if (value.$gt !== undefined) return row[key] > value.$gt;
    return key === 'user' ? String(row[key]) === String(value) : row[key] === value;
  });
}

// Serialize simulated transactions, including rollback. No MongoDB connection.
function fixture(t) {
  process.env.DEV_CREDITS = 'true';
  process.env.DEV_STARTER_POLICY = 'google';
  t.after(() => {
    for (const k of ['DEV_CREDITS', 'DEV_STARTER_POLICY', 'DEV_CREDIT_PRICES', 'DEV_BILLING_OFFERS']) delete process.env[k];
  });
  const db = {};
  let queue = Promise.resolve();
  t.mock.method(Wallet.db, 'transaction', fn => {
    const pending = queue.then(async () => {
      const before = structuredClone(db);
      try { return await fn({ simulated: true }); }
      catch (error) { Object.assign(db, before); throw error; }
    });
    queue = pending.catch(() => {});
    return pending;
  });
  for (const model of [Wallet, LedgerEntry, CreditReservation, Entitlement]) {
    const name = model.modelName;
    db[name] = [];
    const find = q => db[name].find(row => matches(row, q));
    t.mock.method(model, 'findOne', q => ({ lean: async () => find(q) }));
    t.mock.method(model, 'create', async ([row], { session }) => {
      assert.ok(session.simulated);
      assert.ok(!find({ _id: row._id }));
      db[name].push(row);
    });
    const update = (q, op, opts) => {
      assert.ok(opts.session.simulated);
      let row = find(q);
      if (!row && opts.upsert) {
        row = { ...q, ...op.$setOnInsert };
        db[name].push(row);
      }
      if (row) {
        Object.assign(row, op.$set);
        for (const [field, n] of Object.entries(op.$inc || {})) row[field] += n;
      }
      return row;
    };
    t.mock.method(model, 'updateOne', (...args) => {
      const count = Number(!!update(...args));
      return { modifiedCount: count, matchedCount: count };
    });
    t.mock.method(model, 'findOneAndUpdate', (...args) => ({ lean: async () => update(...args) }));
  }
  return db;
}
const starter = account => credits.atomic(s => credits.starter(account, s));
const quote = () => credits.quote(user, 'mcq');
const reserve = (id, version) => credits.atomic(s =>
  credits.reserve(user, id, 'mcq', 'config', version, new Date(), s));
const change = (id, state) => credits.atomic(s => credits.transition(user, id, state, s));

module.exports = generate => {
  for (const provider of ['password', 'google']) test('production ' + provider + ' login grants once, meters usage and never enables checkout', async t => {
    const previous = process.env;
    process.env = { ...previous };
    t.after(() => { process.env = previous; });
    const db = fixture(t);
    process.env.NODE_ENV = 'production';
    delete process.env.DEV_CREDITS;
    process.env.DEV_CREDIT_PRICES = '{"starter":900,"mcq":1}';
    process.env.DEV_BILLING_OFFERS = 'invalid sandbox input';
    const account = { ...student, _id: user, tokenVersion: 0, welcomeEligible: true,
      googleSub: provider === 'google' ? 'fixture' : undefined };
    assert.equal(credits.eligible({ ...account, welcomeEligible: undefined }), false);
    assert.equal(credits.eligible({ ...account, role: 'admin' }), false);
    const auth = require('../services/authSession');
    const login = () => auth.begin({ cookie() {}, json: data => data }, account);
    t.mock.method(require('../models/User'), 'findOneAndUpdate', async (_, update, opts) => {
      assert.ok(opts.session.simulated);
      return { ...account, tokenVersion: account.tokenVersion + update.$inc.tokenVersion };
    });
    t.mock.method(Entitlement, 'find', () => ({ sort: () => ({ lean: async () => [] }) }));
    LedgerEntry.create.mock.mockImplementationOnce(async () => { throw Error('posting failed'); });
    await assert.rejects(login(), /posting failed/);
    assert.equal(db.Wallet.length, 0);
    await Promise.all([login(), login()]);
    const wallet = await credits.summary(account);
    assert.equal(wallet.available, 100);
    assert.equal(wallet.welcomeCredits, 100);
    assert.equal(wallet.sandboxCheckout, false);
    assert.equal(wallet.quotes.mcq.amount, 5);
    const { version } = wallet.quotes.mcq;
    for (let i = 0; i < 20; i++) {
      await reserve('activity' + i, version);
      await change('activity' + i, 'settled');
    }
    await login();
    assert.equal(db.LedgerEntry.filter(row => row.type === 'starter').length, 1);
    assert.equal(db.Wallet[0].available, 0);
    await assert.rejects(reserve('empty', version), { status: 402 });
    process.env.DEV_CREDITS = 'true';
    assert.deepEqual(pricing.catalogue(), []);
    assert.throws(require('../services/payment.service').credentials, { status: 503 });
  });

  for (const provider of ['password', 'google']) test(provider + ' first login grants 100 once and spending requires a top-up', async t => {
    const db = fixture(t);
    process.env.DEV_STARTER_POLICY = 'new-students';
    process.env.DEV_CREDIT_PRICES = '{"starter":500,"mcq":100}';
    const local = t.mock.method(require('../config/local'), 'manualFeatures', () => false);
    const account = { ...student, _id: user, googleSub: provider === 'google' ? 'fixture' : undefined,
      tokenVersion: 0, welcomeEligible: true };
    assert.equal(credits.eligible(account), false);
    local.mock.mockImplementation(() => true);
    assert.equal(credits.eligible({ ...account, welcomeEligible: undefined }), false);
    assert.equal(credits.eligible({ ...account, role: 'admin' }), false);
    const sessions = require('../services/authSession');
    const login = () => sessions.begin({ cookie() {}, json: data => data }, account);
    t.mock.method(require('../models/User'), 'findOneAndUpdate', async (_, update, opts) => {
      assert.ok(opts.session.simulated);
      return { ...account, tokenVersion: account.tokenVersion + update.$inc.tokenVersion };
    });
    t.mock.method(Entitlement, 'find', () => ({ sort: () => ({ lean: async () => [] }) }));
    const response = await login();
    assert.equal(response.user.welcomeEligible, undefined);
    const wallet = await credits.summary(account);
    assert.equal(wallet.welcomeCredits, 100);
    assert.equal(wallet.available, 100);
    const { version } = await quote();
    await reserve('first', version);
    await change('first', 'settled');
    await Promise.all([login(), login()]);
    assert.equal(db.LedgerEntry.filter(row => row.type === 'starter').length, 1);
    assert.equal(db.Wallet[0].available, 0);
    await assert.rejects(reserve('empty', version), { status: 402 });
    await credits.atomic(s => credits.grant({ user, benefits: { kind: 'pack', credits: 100 } }, 'fixture-pack', s));
    await reserve('paid', version);
    assert.equal(db.Wallet[0].reserved, 100);
  });

  test('development rejects ambiguous database targets before provisioning', async () => {
    const { developmentUri, provision } = require('../config/local');
    for (const uri of ['mongodb://localhost/db', 'mongodb+srv://fixture.mongodb.net.invalid/db',
      'mongodb+srv://fixture.mongodb.net/db?dbName=other', 'invalid']) {
      assert.throws(() => developmentUri(uri));
    }
    const uri = developmentUri('mongodb+srv://fixture.mongodb.net/other?retryWrites=true');
    assert.equal(uri, 'mongodb+srv://fixture.mongodb.net/mockmate_dev?retryWrites=true');
    await assert.rejects(provision({ databaseName: 'other' }), /Refusing/);
  });
  test('Atlas demo tools require the development launcher and the designated database', t => {
    const before = process.env;
    const args = process.argv;
    t.after(() => { process.env = before; process.argv = args; });
    const { manualFeatures } = require('../config/local');
    process.env = { NODE_ENV: 'development', MONGO_URI: 'mongodb+srv://fixture.mongodb.net/db' };
    process.argv = ['node', 'server.js', '--development'];
    assert.equal(manualFeatures(), false);
    process.env.MONGO_URI = require('../config/local').developmentUri(process.env.MONGO_URI);
    assert.equal(new URL(process.env.MONGO_URI).pathname, '/mockmate_dev');
    assert.equal(manualFeatures(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(manualFeatures(), false);
    process.env.NODE_ENV = 'development';
    process.argv = ['node', 'server.js'];
    assert.equal(manualFeatures(), false);
  });
  test('designated demo student receives 100 once, only on the development database', async t => {
    const db = fixture(t);
    const before = { ...process.env };
    const args = process.argv;
    process.argv = ['node', 'server.js', '--development'];
    t.after(() => { process.argv = args; });
    process.env.NODE_ENV = 'development';
    t.after(() => {
      for (const key of ['DEV_DEMO_EMAILS', 'MONGO_URI', 'NODE_ENV']) {
        if (before[key] === undefined) delete process.env[key];
        else process.env[key] = before[key];
      }
    });
    process.env.DEV_STARTER_POLICY = 'demo';
    process.env.DEV_DEMO_EMAILS = 'student@example.test';
    process.env.DEV_CREDIT_PRICES = '{"starter":500}';
    const demo = { ...student, email: 'student@example.test', googleSub: undefined };
    process.env.MONGO_URI = 'mongodb://other.invalid/db';
    await starter(demo);
    process.env.MONGO_URI = 'mongodb+srv://fixture.mongodb.net/mockmate_dev';
    await starter({ ...demo, email: 'other@example.test' });
    await starter({ ...demo, role: 'admin' });
    process.env.NODE_ENV = 'production';
    await starter(demo);
    assert.equal(db.Wallet.length, 0);
    process.env.NODE_ENV = 'development';
    await Promise.all([starter(demo), starter(demo)]);
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(db.LedgerEntry.length, 1);
  });

  test('starter credit is opt-in, verified student only and once across price changes', async t => {
    const db = fixture(t);
    await starter({ ...student, googleSub: undefined });
    await starter({ ...student, role: 'admin' });
    process.env.DEV_STARTER_POLICY = 'off';
    await starter(student);
    assert.equal(db.Wallet.length, 0);
    process.env.DEV_STARTER_POLICY = 'google';
    await Promise.all([starter(student), starter(student)]);
    process.env.DEV_CREDIT_PRICES = '{"starter":200}';
    await starter(student);
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(db.LedgerEntry.length, 1);
  });

  test('wallet serializes competing spends, settlement and audited refund replays', async t => {
    const db = fixture(t);
    process.env.DEV_CREDIT_PRICES = '{"starter":5}';
    await starter(student);
    const { version } = await quote();
    const results = await Promise.allSettled([reserve('a', version), reserve('b', version)]);
    assert.equal(results[1].reason.status, 402);
    assert.equal(await reserve('a', version), false);
    assert.equal(db.Wallet[0].reserved, 5);
    await change('a', 'settled');
    await change('a', 'settled');
    await assert.rejects(change('a', 'released'));
    await assert.rejects(credits.refund(student, user, 'a', 'denied'));
    for (let i = 0; i < 2; i++) await credits.refund({ id: 'ops', role: 'admin' }, user, 'a', 'failure');
    assert.deepEqual(db.Wallet[0], { _id: user, available: 5, reserved: 0 });
    assert.deepEqual(db.LedgerEntry.map(r => r.type), ['starter', 'reserve', 'settled', 'refunded']);
  });

  test('metered generation failure releases funds and a failed ledger insert rolls back', async t => {
    const db = fixture(t);
    await starter(student);
    const { version } = await quote();
    LedgerEntry.create.mock.mockImplementationOnce(async () => { throw Error('write failed'); });
    await assert.rejects(reserve('a', version), /write failed/);
    generate.mock.mockImplementationOnce(async () => { throw Error('fixture'); });
    await assert.rejects(require('../services/mcq.service').start(user, {
      role: 'Developer', difficulty: 'easy', requestKey: 'fixture-key', quoteVersion: version,
    }), /generate/);
    assert.equal(db.CreditReservation[0].state, 'released');
    assert.deepEqual(db.Wallet[0], { _id: user, available: 100, reserved: 0 });
  });

  test('allowance expires, rejects stale quotes, restores released use and enforces limit', async t => {
    const db = fixture(t);
    const benefits = { kind: 'plan', days: 1, activity: 'mcq', limit: 1 };
    await credits.atomic(s => credits.grant({ user, benefits, planId: 'fixture' }, 'p', s));
    const { version, amount } = await quote();
    assert.equal(amount, 0);
    await reserve('a', version);
    await assert.rejects(reserve('b', version), /Price changed/);
    await change('a', 'released');
    assert.equal((await quote()).amount, 0);
    db.Entitlement[0].expiresAt = new Date(0);
    assert.equal((await quote()).amount, 5);
    await assert.rejects(reserve('b', version), /Price changed/);
  });

  test('credit pack grant and reversal are idempotent, spent credits require review', async t => {
    const db = fixture(t);
    const row = { user, benefits: { kind: 'pack', credits: 10 }, razorpayPaymentId: 'p' };
    for (let i = 0; i < 2; i++) await credits.atomic(s => credits.grant(row, 'p', s));
    await reserve('a', (await quote()).version);
    await assert.rejects(credits.atomic(s => credits.reverse(row, s)), /Insufficient/);
    await change('a', 'released');
    for (let i = 0; i < 2; i++) await credits.atomic(s => credits.reverse(row, s));
    assert.equal(db.Wallet[0].available, 0);
  });

  test('credit catalogue requires safe positive integers and unique offers', t => {
    fixture(t);
    const item = { planId: 'fixture', amount: 1250, kind: 'pack', name: 'Fixture', credits: 5 };
    process.env.DEV_BILLING_OFFERS = JSON.stringify([item]);
    assert.equal(pricing.catalogue()[0].price, '₹12.50');
    process.env.DEV_BILLING_OFFERS = JSON.stringify([item, item]);
    assert.throws(pricing.catalogue);
    process.env.DEV_CREDIT_PRICES = '{"mcq":-1}';
    assert.throws(pricing.prices);
  });
};

module.exports.funded = async (t, activity) => {
  const db = fixture(t);
  await starter(student);
  return { db, quoteVersion: (await credits.quote(user, activity)).version };
};
