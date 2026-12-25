// Parser messages, validation errors and database stacks can contain private input.
module.exports = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const fail = (status, message) => res.status(status).json({
    success: false, message, requestId: req.requestId,
  });
  if (err.type === 'entity.too.large') return fail(413, 'Request too large.');
  if (err.type === 'encoding.unsupported' || err.type === 'charset.unsupported') {
    return fail(415, 'Unsupported request encoding.');
  }
  if (err.type === 'entity.parse.failed' || err.name === 'ValidationError' || err.name === 'CastError') {
    return fail(400, 'Invalid request.');
  }
  if (err.code === 11000) return fail(409, 'Request conflict.');
  console.error(JSON.stringify({
    level: 'error', event: 'api_error', requestId: req.requestId,
    method: req.method, path: req.originalUrl?.split('?')[0] || '',
  }));
  return fail(500, 'Internal server error.');
};
