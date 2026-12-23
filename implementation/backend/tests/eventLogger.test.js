const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { requestLogger } = require('../services/eventLogger');

test('logs request metadata without including query strings or payload contents', () => {
  const req = {
    method: 'POST',
    path: '/login',
    url: '/login?returnTo=%2Fdashboard',
    body: { email: 'admin@example.test', password: 'must-not-be-logged' },
    requestId: null,
  };
  const res = new EventEmitter();
  res.statusCode = 200;
  res.writableFinished = true;
  const output = [];
  const originalLog = console.log;
  console.log = (line) => output.push(line);

  try {
    requestLogger(req, res, () => {});
    res.emit('finish');
  } finally {
    console.log = originalLog;
  }

  assert.equal(output.length, 1);
  const entry = JSON.parse(output[0]);
  assert.equal(entry.event, 'http.request.completed');
  assert.equal(entry.method, 'POST');
  assert.equal(entry.path, '/login');
  assert.equal(entry.statusCode, 200);
  assert.equal(entry.requestId, req.requestId);
  assert.doesNotMatch(output[0], /must-not-be-logged|admin@example\.test|returnTo/);
});

test('logs requests that close before their response finishes', () => {
  const req = { method: 'GET', path: '/api/gps/devices' };
  const res = new EventEmitter();
  res.statusCode = 200;
  res.writableFinished = false;
  const output = [];
  const originalLog = console.log;
  console.log = (line) => output.push(line);

  try {
    requestLogger(req, res, () => {});
    res.emit('close');
  } finally {
    console.log = originalLog;
  }

  assert.equal(JSON.parse(output[0]).event, 'http.request.aborted');
});
