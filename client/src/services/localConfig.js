export function apiTarget(development, configured) {
  if (!development) return configured || '/api'
  // A copied deployment URL must never redirect local development traffic.
  return /^http:\/\/(localhost|127\.0\.0\.1):5800\/api\/?$/.test(configured) ? configured : '/api'
}

export function testCheckoutKey(configured) {
  return typeof configured === 'string' && /^rzp_test_[a-zA-Z0-9]+$/.test(configured)
}
