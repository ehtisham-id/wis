const { logEvent } = require('../services/eventLogger');

module.exports = function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status = error.status || error.statusCode || 500;
  const message = error.type === 'entity.parse.failed'
    ? 'Invalid JSON request body'
    : status >= 500
      ? 'Internal server error'
      : error.message;

  if (status >= 500) {
    logEvent('error', 'http.request.failed', {
      requestId: req.requestId,
      statusCode: status,
      errorName: typeof error.name === 'string' ? error.name : 'Error',
      errorCode: typeof error.code === 'string' ? error.code : undefined,
    });
  }
  res.status(status).json({
    error: message,
    ...(error.field ? { field: error.field } : {}),
  });
};
