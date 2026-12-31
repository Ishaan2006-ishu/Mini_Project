const { createHash } = require('node:crypto');
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const development = () => ['development', 'test'].includes(process.env.NODE_ENV);
const sandboxCheckout = () => development() && process.env.DEV_CREDITS === 'true';
const enabled = () => process.env.NODE_ENV === 'production' || sandboxCheckout();
const defaults = { starter: 100, mcq: 5, resume: 10, hr: 20, technical: 25, company: 30, full: 40 };
function positive(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw Error('Invalid development configuration');
  return value;
}
function prices() {
  const overrides = development() ? JSON.parse(process.env.DEV_CREDIT_PRICES || '{}') : {};
  const result = {};
  for (const [key, value] of Object.entries(defaults)) result[key] = positive(overrides[key] ?? value);
  return { ...result, version: digest(result) };
}
function catalogue() {
  if (!sandboxCheckout()) return [];
  const seen = new Set();
  return JSON.parse(process.env.DEV_BILLING_OFFERS || '[]').map(item => {
    const { planId, name, amount, kind, credits, days, activity, limit } = item;
    if (typeof planId !== 'string' || !/^[a-z0-9-]{1,80}$/.test(planId) || seen.has(planId) ||
        typeof name !== 'string' || (!name.trim() || name.trim() !== name) || name.length > 100) throw Error('Invalid offer');
    seen.add(planId);
    positive(amount);
    let benefits, features, period;
    if (kind === 'pack') {
      benefits = { kind, credits: positive(credits) };
      features = [credits + ' credits'];
      period = 'one time';
    } else if (kind === 'plan' && ['mcq', 'technical'].includes(activity)) {
      benefits = { kind, days: positive(days), activity, limit: positive(limit) };
      if (days > 3650) throw Error('Invalid duration');
      features = [limit + ' included ' + activity + ' sessions', 'No automatic renewal'];
      period = days + ' days';
    } else throw Error('Unsupported offer');
    const version = digest([planId, name, amount, benefits]);
    return { planId, name, amount, version, benefits, features, period,
      price: '₹' + Math.floor(amount / 100) + '.' + String(amount % 100).padStart(2, '0'),
      badge: kind === 'pack' ? 'Credits' : 'Premium', cta: 'Test checkout' };
  });
}
module.exports = { enabled, sandboxCheckout, prices, catalogue, digest, positive };
