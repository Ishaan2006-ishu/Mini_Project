const buckets = new Map();
const windowMs = 10 * 60 * 1000;
const capacity = 5000;
let sweepAt = 0;

module.exports = function apiRateLimit(limit = 300) {
  return (req, res, next) => {
    if (req.path === '/health/live' || req.path === '/health/ready') return next();
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [key, entry] of buckets) if (entry.until <= now) buckets.delete(key);
      sweepAt = now + 60000;
    }
    const key = 'ip:' + req.ip;
    const entry = buckets.get(key);
    if (!entry || entry.until <= now) {
      if (buckets.size >= capacity) return res.status(503).json({
        success: false, message: 'Service busy. Please retry shortly.',
      });
      buckets.set(key, { count: 1, until: now + windowMs });
      return next();
    }
    if (entry.count >= limit) return res.status(429).json({
      success: false, message: 'Too many requests. Please try again later.',
    });
    entry.count++;
    next();
  };
};
