const assert = require('node:assert/strict');
const { test } = require('node:test');
const { summarize } = require('../services/gpsStatisticsService');

test('summarizes recorded route distance and speed while excluding simulated fixes', () => {
  const statistics = summarize([
    {
      latitude: 0,
      longitude: 0.001,
      speed: 4,
      lastSeen: '2026-01-01T00:00:01.000Z',
      isSimulatedOffset: false,
    },
    {
      latitude: 0,
      longitude: 0,
      speed: 2,
      lastSeen: '2026-01-01T00:00:00.000Z',
      isSimulatedOffset: false,
    },
    {
      latitude: 0,
      longitude: 0.002,
      speed: null,
      lastSeen: '2026-01-01T00:00:02.000Z',
      isSimulatedOffset: false,
    },
    {
      latitude: 0,
      longitude: 0.003,
      speed: 100,
      lastSeen: '2026-01-01T00:00:03.000Z',
      isSimulatedOffset: true,
    },
  ]);

  assert.equal(statistics.fixCount, 3);
  assert.equal(statistics.speedSampleCount, 2);
  assert.equal(statistics.averageSpeedMps, 3);
  assert.equal(statistics.maxSpeedMps, 4);
  assert.equal(statistics.durationSeconds, 2);
  assert.ok(statistics.distanceMeters > 222 && statistics.distanceMeters < 223);
});

test('returns zero distance and no speed or duration for empty history', () => {
  assert.deepEqual(summarize([]), {
    fixCount: 0,
    speedSampleCount: 0,
    distanceMeters: 0,
    averageSpeedMps: null,
    maxSpeedMps: null,
    durationSeconds: null,
  });
});
