function validateProduction() {
  const required = ['MONGO_URI', 'JWT_SECRET', 'CORS_ORIGIN'];
  for (const name of required) {
    if (!process.env[name]?.trim()) throw Error('Production configuration requires ' + name + '.');
  }
  if (process.env.JWT_SECRET.length < 32) throw Error('Production JWT_SECRET must contain at least 32 characters.');
  if (process.env.CORS_ORIGIN === '*' || process.env.CORS_ORIGIN.includes('*')) {
    throw Error('Production CORS_ORIGIN must be an explicit HTTPS allowlist.');
  }
  if (process.env.CORS_ORIGIN.split(',').some(origin => !/^https:\/\/[^/]+$/i.test(origin.trim()))) {
    throw Error('Production CORS origins must use HTTPS.');
  }
  if (process.env.TRUST_PROXY && !/^\d+$/.test(process.env.TRUST_PROXY)) {
    throw Error('TRUST_PROXY must be a non-negative proxy hop count.');
  }
  if (process.env.RAZORPAY_KEY_ID && !process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
    throw Error('Live Razorpay credentials are disabled until production approval.');
  }
  return true;
}
module.exports = { validateProduction };
