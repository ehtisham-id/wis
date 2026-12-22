const assert = require('node:assert/strict');
const { test } = require('node:test');
const { analyze, summarize } = require('../services/gpsStatisticsService');

function fix(lastSeen, latitude, longitude, overrides = {}) {
  return {
    deviceId: 'D1',
    animalId: 'A1',
    lastSeen,
    latitude,
    longitude,
    accuracy: 5,
    altitude: 500,
    speed: 1,
    heading: 90,
    isSimulatedOffset: false,
    ...overrides,
  };
}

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

test('analyzes movement and activity statistics from consecutive GPS intervals', () => {
  const points = [
    fix('2026-01-01T00:00:00Z', 0, 0, { altitude: 100 }),
    fix('2026-01-01T00:10:00Z', 0, 0.001, { altitude: 110 }),
    fix('2026-01-01T00:20:00Z', 0, 0.002, { altitude: 100 }),
    fix('2026-01-01T00:30:00Z', 0, 0.002, { altitude: 100 }),
    fix('2026-01-01T00:40:00Z', 0, 0.002, { altitude: 100 }),
    fix('2026-01-01T00:50:00Z', 0, 0.001, { altitude: 100 }),
  ];
  const result = analyze(points, { options: { speedThresholdKmh: 0.5, minStopMinutes: 5 } });
  const { movement, activity } = result.calculated;

  assert.equal(result.dataStatus, 'sufficient');
  assert.ok(Math.abs(movement.totalDistanceKm - 0.3336) < 0.0005);
  assert.ok(Math.abs(movement.averageSpeedKmh - 0.4003) < 0.002);
  assert.ok(Math.abs(movement.maximumSpeedKmh - 0.6672) < 0.005);
  assert.equal(movement.minimumSpeedKmh, 0);
  assert.ok(Math.abs(movement.medianSpeedKmh - 0.6672) < 0.005);
  assert.ok(Math.abs(movement.displacementKm - 0.1112) < 0.001);
  assert.ok(Math.abs(movement.pathEfficiencyPercent - 33.33) < 0.1);
  assert.ok(Math.abs(movement.speedStandardDeviationKmh - 0.3268) < 0.01);
  assert.ok(Math.abs(movement.speedVarianceKmh2 - 0.1068) < 0.01);
  assert.ok(Math.abs(movement.directionConsistency.index - 1 / 3) < 0.01);
  assert.ok(Math.abs(movement.acceleration.meanAbsoluteMps2 - 0.0002) < 0.0001);

  assert.equal(activity.activeTimeSeconds, 1800);
  assert.equal(activity.inactiveTimeSeconds, 1200);
  assert.equal(activity.movementRatioPercent, 60);
  assert.equal(activity.stopCount, 1);
  assert.equal(activity.averageStopDurationSeconds, 1200);
  assert.equal(activity.maximumStopDurationSeconds, 1200);
  assert.equal(activity.movementEpisodeCount, 2);
  assert.equal(activity.averageMovementEpisodeDurationSeconds, 900);
  assert.match(activity.note, /does not confirm sleeping, feeding, or resting behaviour/i);

  assert.equal(result.series.daily[0].period, '2026-01-01');
  assert.equal(result.series.weekly[0].period, '2026-W01');
  assert.equal(result.series.monthly[0].period, '2026-01');
});

test('filters invalid, simulated, inaccurate, duplicate and outlier GPS records', () => {
  const points = [
    fix('2026-01-01T00:00:00Z', 0, 0),
    fix('2026-01-01T00:10:00Z', 0, 0.001),
    fix('2026-01-01T00:20:00Z', 0, 1),
    fix('2026-01-01T00:30:00Z', 0, 0.002),
    fix('2026-01-01T00:40:00Z', 0, 0.003, { isSimulatedOffset: true }),
    fix('2026-01-01T00:50:00Z', null, 0.003),
    fix('not-a-date', 0, 0.003),
    fix('2026-01-01T01:00:00Z', 0, 0.003, { accuracy: 500 }),
    fix('2026-01-01T00:30:00Z', 0, 0.002),
  ];
  const result = analyze(points, { options: { accuracyMaxM: 100, maxSpeedKmh: 150 } });
  const { raw } = result;
  const { movement } = result.calculated;

  assert.equal(raw.totalRecords, 9);
  assert.equal(raw.validFixCount, 3);
  assert.equal(raw.excluded.simulatedOffset, 1);
  assert.equal(raw.excluded.missingCoordinates, 1);
  assert.equal(raw.excluded.invalidTimestamps, 1);
  assert.equal(raw.excluded.inaccurateReadings, 1);
  assert.equal(raw.excluded.duplicateTimestamps, 1);
  assert.equal(raw.excluded.outlierFixes, 1);
  assert.equal(raw.outlierIntervalCount, 0);
  assert.ok(Math.abs(movement.totalDistanceKm - 0.2224) < 0.001);
  assert.ok(movement.maximumSpeedKmh < 1);
});

test('reports insufficient GPS data instead of inventing statistics', () => {
  const result = analyze([fix('2026-01-01T00:00:00Z', 33.6844, 73.0479)]);
  assert.equal(result.dataStatus, 'insufficient');
  assert.equal(result.message, 'Insufficient GPS data');
  assert.equal(result.calculated.movement.averageSpeedKmh, null);
  assert.equal(result.calculated.geography.homeRange.mcp100Km2, null);
  assert.equal(result.calculated.geography.homeRange.mcp95Km2, null);
  assert.equal(result.calculated.geography.homeRange.coreHomeRange50KdeKm2, null);
  assert.equal(analyze([]).dataStatus, 'insufficient');
});

test('calculates home range, heatmap, clusters, elevation and geofence crossings', () => {
  const points = [
    fix('2026-01-01T00:00:00Z', 33.6844, 73.0479, { altitude: 500 }),
    fix('2026-01-01T00:10:00Z', 33.6854, 73.0479, { altitude: 520 }),
    fix('2026-01-01T00:20:00Z', 33.6854, 73.0489, { altitude: 510 }),
    fix('2026-01-01T00:30:00Z', 33.6844, 73.0489, { altitude: 530 }),
    fix('2026-01-01T00:40:00Z', 33.6844, 73.0479, { altitude: 515 }),
  ];
  const geofences = [
    {
      geofenceId: 'G1',
      name: 'Core area',
      type: 'circle',
      center: { latitude: 33.6844, longitude: 73.0479 },
      radiusKm: 0.1,
    },
  ];
  const result = analyze(points, {
    options: { gridSizeKm: 0.5, clusterEpsKm: 0.5, clusterMinPoints: 2, minStopMinutes: 1 },
    geofences,
  });
  const geography = result.calculated.geography;

  assert.ok(geography.homeRange.mcp100Km2 > geography.homeRange.mcp95Km2);
  assert.ok(geography.homeRange.mcp100Km2 > 0);
  assert.ok(geography.homeRange.coreHomeRange50KdeKm2 > 0);
  assert.match(geography.projection.crs, /UTM zone 43N/);
  assert.ok(geography.heatmap.cellCount > 0);
  assert.equal(
    geography.heatmap.cells.reduce((sum, cell) => sum + cell.observationCount, 0),
    points.length,
  );
  assert.ok(geography.heatmap.cells.reduce((sum, cell) => sum + cell.timeSeconds, 0) > 0);
  assert.ok(geography.frequentlyVisitedLocations.length >= 1);
  assert.equal(geography.elevation.averageMeters, 515);
  assert.equal(geography.elevation.minimumMeters, 500);
  assert.equal(geography.elevation.maximumMeters, 530);
  assert.equal(geography.elevation.totalGainMeters, 40);
  assert.equal(geography.elevation.totalLossMeters, 25);

  assert.equal(geography.geofenceCrossings.geofenceCount, 1);
  assert.equal(geography.geofenceCrossings.entryCount, 1);
  assert.equal(geography.geofenceCrossings.exitCount, 1);
  const types = geography.geofenceCrossings.crossings.map((crossing) => crossing.type);
  assert.deepEqual(types, ['exit', 'entry']);
  assert.ok(geography.geofenceCrossings.crossings.every((crossing) =>
    crossing.animalId === 'A1' && crossing.deviceId === 'D1' && crossing.geofenceName === 'Core area'));
});

test('detects polygon geofence crossings and turning angles over directional segments', () => {
  const points = [
    fix('2026-01-01T00:00:00Z', 0, 0),
    fix('2026-01-01T00:10:00Z', 0, 0.001),
    fix('2026-01-01T00:20:00Z', 0.001, 0.001),
    fix('2026-01-01T00:30:00Z', 0.001, 0),
  ];
  const polygon = {
    geofenceId: 'P1',
    name: 'Square',
    type: 'polygon',
    vertices: [
      { latitude: -0.0005, longitude: -0.0005 },
      { latitude: -0.0005, longitude: 0.0015 },
      { latitude: 0.0015, longitude: 0.0015 },
      { latitude: 0.0015, longitude: -0.0005 },
    ],
  };
  const result = analyze(points, { geofences: [polygon] });
  const turning = result.calculated.movement.turningAngle;
  assert.ok(turning.sampleCount >= 2);
  assert.ok(turning.averageAbsoluteDegrees > 80 && turning.averageAbsoluteDegrees < 100);
  assert.equal(result.calculated.geography.geofenceCrossings.entryCount, 0);
  assert.equal(result.calculated.geography.geofenceCrossings.exitCount, 0);
});
