// Fixed windows for the current single API process. Keep memory bounded even
// when every request uses a different address. Do not trust forwarded headers.
const buckets = new Map();
const windowMs = 10 * 60 * 1000;
const capacity = 20000;
let sweepAt = 0;

function allow(key, limit, now) {
  const entry = buckets.get(key);
  if (entry && entry.until > now) {
    if (entry.count >= limit) return false;
    entry.count++;
    return true;
  }
  if (buckets.size >= capacity) return false;
  buckets.set(key, { count: 1, until: now + windowMs });
  return true;
}

module.exports = function authLimits(group, perAccount, perIp) {
  return (req, res, next) => {
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [key, entry] of buckets) if (entry.until <= now) buckets.delete(key);
      sweepAt = now + 60000;
    }
    const blocked = () => res.status(429).json({
      success: false, message: 'Too many requests. Please try again later.',
    });
    if (!allow(group + ':ip:' + req.ip, perIp, now)) return blocked();
    if (!perAccount) return next();
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254 ||
        !/^[\w.-]+@[\w.-]+\.[\w]+$/.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'A valid email is required.' });
    }
    req.body.email = email.trim().toLowerCase();
    if (!allow(group + ':account:' + req.body.email, perAccount, now)) return blocked();
    next();
  };
};
