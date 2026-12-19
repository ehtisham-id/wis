const { randomUUID } = require('node:crypto');

function logEvent(level, event, details = {}) {
  console.log(JSON.stringify({
    ...details,
    timestamp: new Date().toISOString(),
    level,
    event,
  }));
}

function requestLogger(req, res, next) {
  const requestId = randomUUID();
  const startedAt = process.hrtime.bigint();
  req.requestId = requestId;

  function logRequest(event, level) {
    logEvent(level, event, {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Number((Number(process.hrtime.bigint() - startedAt) / 1e6).toFixed(2)),
    });
  }

  res.once('finish', () => {
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logRequest('http.request.completed', level);
  });
  res.once('close', () => {
    if (!res.writableFinished) logRequest('http.request.aborted', 'warn');
  });
  next();
}

module.exports = { logEvent, requestLogger };
