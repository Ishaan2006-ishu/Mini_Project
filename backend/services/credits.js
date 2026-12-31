const { Wallet, LedgerEntry, CreditReservation, Entitlement } = require('../models/accounting');
const pricing = require('./pricing');

class CreditError extends Error {
  constructor(message, status = 409) { super(message); this.status = status; }
}
const atomic = work => Wallet.db.transaction(work, { writeConcern: { w: 'majority' } });
const one = (model, filter, session) => model.findOne(filter, null, { session }).lean();
const add = (model, row, session) => model.create([row], { session });
const key = (user, type, ref) => [user, type, ref].join(':');

async function post(user, type, referenceId, available, reserved, session, actor = 'system', activity) {
  if (!session || ![available, reserved].every(Number.isSafeInteger)) throw Error('Invalid posting');
  const _id = key(user, type, referenceId);
  const prior = await one(LedgerEntry, { _id }, session);
  if (prior) {
    if (prior.availableDelta !== available || prior.reservedDelta !== reserved) {
      throw new CreditError('Conflicting ledger reference.');
    }
    return prior;
  }
  const filter = { _id: String(user) };
  for (const [field, delta] of Object.entries({ available, reserved })) {
    filter[field] = delta < 0 ? { $gte: -delta } : { $lte: Number.MAX_SAFE_INTEGER - delta };
  }
  if (available >= 0 && reserved >= 0) {
    await Wallet.updateOne({ _id: String(user) }, { $setOnInsert: { available: 0, reserved: 0 } },
      { upsert: true, session });
  }
  const wallet = await Wallet.findOneAndUpdate(filter,
    { $inc: { available, reserved } }, { session, returnDocument: 'after' }).lean();
  if (!wallet) throw new CreditError('Insufficient credits or invalid balance.', 402);
  const entry = { _id, user, type, referenceId, actor, activity, availableDelta: available, reservedDelta: reserved,
    available: wallet.available, reserved: wallet.reserved };
  await add(LedgerEntry, entry, session);
  return entry;
}

function eligible(user) {
  if (!pricing.enabled() || user.role !== 'student') return false;
  if (process.env.NODE_ENV === 'production') return user.welcomeEligible === true;
  const policy = process.env.DEV_STARTER_POLICY;
  if (policy === 'demo' || policy === 'new-students') {
    if (!require('../config/local').manualFeatures()) return false;
    if (policy === 'new-students' && user.welcomeEligible === true) return true;
    return Boolean(user.email) && (process.env.DEV_DEMO_EMAILS || '').split(',')
        .some(email => email.trim().toLowerCase() === user.email.toLowerCase());
  }
  return process.env.DEV_STARTER_POLICY === 'google' && Boolean(user.googleSub);
}
async function starter(user, session) {
  if (!eligible(user)) return;
  const ref = 'welcome';
  if (!await one(LedgerEntry, { _id: key(user.id, 'starter', ref) }, session)) {
    const amount = process.env.NODE_ENV !== 'production' && process.env.DEV_STARTER_POLICY === 'google'
      ? pricing.prices().starter : 100;
    await post(user.id, 'starter', ref, amount, 0, session);
  }
}

function active(user, now) {
  return { user, status: 'active', startsAt: { $lte: now }, expiresAt: { $gt: now },
    $expr: { $lt: ['$used', '$limit'] } };
}
async function quote(user, activity, session) {
  if (!pricing.enabled()) return { amount: 0, version: 'off' };
  if (!['mcq', 'technical', 'resume', 'hr', 'company', 'full'].includes(activity)) throw new CreditError('Unknown activity.');
  const prices = pricing.prices();
  const pass = await Entitlement.findOne({ ...active(user, new Date()), activity }, null,
    { session, sort: { expiresAt: 1, _id: 1 } }).lean();
  return { amount: pass ? 0 : prices[activity], entitlement: pass?._id,
    version: pricing.digest([activity, prices.version, pass?._id]) };
}

async function reserve(user, id, activity, fingerprint, version, expiresAt, session) {
  const prior = await one(CreditReservation, { _id: id }, session);
  if (prior) {
    if (String(prior.user) !== String(user) || prior.fingerprint !== fingerprint ||
        prior.activity !== activity) throw new CreditError('Start key already used.');
    return false;
  }
  const current = await quote(user, activity, session);
  if (!pricing.enabled() || current.version !== version) throw new CreditError('Price changed. Refresh your quote.');
  if (current.entitlement) {
    const result = await Entitlement.updateOne({ _id: current.entitlement, ...active(user, new Date()) },
      { $inc: { used: 1 } }, { session });
    if (result.modifiedCount !== 1) throw new CreditError('Plan allowance changed. Refresh your quote.');
  }
  await post(user, 'reserve', id, -current.amount, current.amount, session, 'system', activity);
  await add(CreditReservation, { _id: id, user, activity, fingerprint, expiresAt,
    pricingVersion: version, amount: current.amount, entitlement: current.entitlement, state: 'reserved' }, session);
  return true;
}

async function transition(user, id, state, session, actor) {
  const row = await one(CreditReservation, { _id: id, user }, session);
  if (!row) throw new CreditError('Reservation missing.');
  if (row.state === state) return;
  const previous = state === 'refunded' ? 'settled' : 'reserved';
  if (row.state !== previous || !['settled', 'released', 'refunded'].includes(state)) {
    throw new CreditError('Reservation already finalized.');
  }
  const result = await CreditReservation.updateOne({ _id: id, user, state: previous },
    { $set: { state } }, { session });
  if (result.modifiedCount !== 1) throw new CreditError('Reservation changed.');
  if (state !== 'settled' && row.entitlement) {
    const restored = await Entitlement.updateOne({ _id: row.entitlement, user, used: { $gte: 1 } },
      { $inc: { used: -1 } }, { session });
    if (restored.modifiedCount !== 1) throw new CreditError('Allowance unavailable.');
  }
  await post(user, state, id, state === 'settled' ? 0 : row.amount,
    state === 'refunded' ? 0 : -row.amount, session, actor, row.activity);
}

// The session write and the final accounting entry must commit together.
async function finalize(row, success, write) {
  if (!row.creditReservationId) return write(null);
  return atomic(async session => {
    const updated = await write(session);
    if (updated) await transition(row.user, row.creditReservationId, success ? 'settled' : 'released', session);
    return updated;
  });
}

async function grant(row, paymentId, session) {
  const benefit = row.benefits;
  if (benefit.kind === 'pack') {
    return post(row.user, 'purchase', paymentId, pricing.positive(benefit.credits), 0, session, 'razorpay');
  }
  if (benefit.kind !== 'plan') throw new CreditError('Unsupported plan.');
  const startsAt = new Date();
  await add(Entitlement, { _id: paymentId, user: row.user, planId: row.planId,
    startsAt, expiresAt: new Date(+startsAt + pricing.positive(benefit.days) * 86400000),
    activity: benefit.activity, limit: pricing.positive(benefit.limit), used: 0, status: 'active' }, session);
}

async function reverse(row, session) {
  if (row.benefits.kind === 'pack') {
    return post(row.user, 'pack-refund', row.razorpayPaymentId, -pricing.positive(row.benefits.credits), 0, session, 'razorpay');
  }
  const result = await Entitlement.updateOne({ _id: row.razorpayPaymentId, user: row.user, status: 'active' },
    { $set: { status: 'revoked' } }, { session });
  if (result.modifiedCount !== 1) throw new CreditError('Entitlement requires review.');
}

async function summary(user) {
  if (!pricing.enabled()) return { enabled: false, legacy: !!user.isPremium };
  const wallet = await one(Wallet, { _id: user.id });
  const welcome = wallet && await one(LedgerEntry, { _id: key(user.id, 'starter', 'welcome') });
  const plans = await Entitlement.find({ user: user.id, status: 'active', startsAt: { $lte: new Date() },
    expiresAt: { $gt: new Date() } }).sort('expiresAt').lean();
  return { enabled: true, sandboxCheckout: pricing.sandboxCheckout(),
    available: wallet?.available || 0, reserved: wallet?.reserved || 0,
    welcomeCredits: welcome?.availableDelta || 0, legacy: !!user.isPremium, plans, quotes: {
      full: await quote(user.id, 'full'), hr: await quote(user.id, 'hr'), company: await quote(user.id, 'company'),
      resumeInterview: { amount: 0, version: 'off' }, jd: { amount: 0, version: 'off' },
      resume: await quote(user.id, 'resume'), mcq: await quote(user.id, 'mcq'),
      technical: await quote(user.id, 'technical') } };
}

async function refund(admin, user, id, reason) {
  if (admin?.role !== 'admin' || !admin.id || typeof reason !== 'string' ||
      !reason.trim() || reason.length > 200) throw new CreditError('Admin and reason required.', 403);
  return atomic(session => transition(user, id, 'refunded', session, admin.id + ': ' + reason.trim()));
}

module.exports = { eligible, refund, CreditError, atomic, starter, quote, reserve, transition, finalize, grant, reverse, summary };
