const { randomUUID } = require('node:crypto');

module.exports = function requestContext(req, res, next) {
  const supplied = req.get('x-request-id');
  const requestId = typeof supplied === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(supplied)
    ? supplied
    : randomUUID();
  req.requestId = requestId;
  res.set('X-Request-ID', requestId);
  next();
};
