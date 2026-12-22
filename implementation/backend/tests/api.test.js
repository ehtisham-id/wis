const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');
const gpsDeviceModel = require('../models/gpsDeviceModel');
const authService = require('../services/authService');

let server;
let baseUrl;
let rootUrl;
let adminCookie;

async function fetchAsAdmin(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      Cookie: adminCookie,
    },
  });
}

const telemetry = {
  deviceId: 'WIS-TEST-4821',
  type: 'Mobile Beacon',
  battery: 87,
  signal: 'Strong',
  status: 'online',
  lastSeen: new Date().toISOString(),
  latitude: 12.971599,
  longitude: 77.594563,
  accuracy: 5,
  altitude: 920,
  speed: 0.6,
  heading: 140,
  isSimulatedOffset: false,
  source: 'test_gps',
};

before(async () => {
  await authService.initialize({
    adminEmail: 'admin@example.test',
    adminPassword: 'test-only-admin-password',
    sessionSecret: 'test-session-secret-with-more-than-32-bytes',
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  rootUrl = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${rootUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: 'admin@example.test', password: 'test-only-admin-password' }),
    redirect: 'manual',
  });
  assert.equal(login.status, 302);
  adminCookie = login.headers.get('set-cookie').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('accepts telemetry-only devices and exposes all device and location columns', async () => {
  const post = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(telemetry),
  });
  assert.equal(post.status, 200);
  const saved = (await post.json()).device;
  assert.equal(saved.deviceId, telemetry.deviceId);
  assert.equal(saved.animal, 'Unassigned');
  assert.equal(saved.latitude, telemetry.latitude);
  assert.equal(saved.status, 'online');

  const [devicesResponse, locationsResponse] = await Promise.all([
    fetchAsAdmin('/gps/devices'),
    fetchAsAdmin('/gps/locations'),
  ]);
  const devices = await devicesResponse.json();
  const locations = await locationsResponse.json();
  assert.equal(devicesResponse.status, 200);
  assert.equal(locationsResponse.status, 200);
  assert.deepEqual(locations.items, devices.items);
  assert.equal(devices.total, devices.items.length);
  assert.deepEqual(
    Object.keys(devices.items.find((device) => device.deviceId === telemetry.deviceId)),
    [
      'deviceId', 'animalId', 'animalName', 'species', 'animal', 'type', 'battery', 'signal',
      'status', 'lastSeen', 'latitude', 'longitude', 'accuracy', 'altitude', 'speed',
      'heading', 'isSimulatedOffset', 'source', 'breed', 'gender', 'age', 'weight', 'imageUrl',
    ],
  );
});

test('rejects animal assignment fields in telemetry and validates telemetry fields', async () => {
  const injected = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...telemetry, animalId: 'WIS-TGR-4821' }),
  });
  assert.equal(injected.status, 400);
  assert.equal((await injected.json()).field, 'animalId');

  const invalid = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...telemetry, battery: 101 }),
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).field, 'battery');
});

test('normalizes device numeric formats and compass headings without rejecting valid telemetry', async () => {
  const flexibleTelemetry = {
    ...telemetry,
    deviceId: 'WIS-TEST-HEADING',
    battery: '87.5',
    latitude: '12.971599',
    longitude: '77.594563',
    accuracy: '5.5',
    heading: 721.25,
    altitude: null,
    speed: null,
    isSimulatedOffset: undefined,
  };
  const response = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(flexibleTelemetry),
  });
  assert.equal(response.status, 200);
  const saved = (await response.json()).device;
  assert.equal(saved.battery, 87.5);
  assert.equal(saved.latitude, 12.971599);
  assert.equal(saved.heading, 1.25);
  assert.equal(saved.altitude, null);
  assert.equal(saved.speed, null);
  assert.equal(saved.isSimulatedOffset, false);

  const north = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...telemetry, deviceId: 'WIS-TEST-NORTH', heading: 360 }),
  });
  assert.equal((await north.json()).device.heading, 0);
});

test('assigns and edits animal details without telemetry overwriting them', async () => {
  const assignment = {
    animalId: 'WIS-TGR-4821',
    animalName: 'Shera-4821',
    species: 'Tiger',
    breed: 'Bengal tiger',
    gender: 'Female',
    age: 6,
    weight: 122.5,
    imageUrl: 'https://example.test/shera.jpg',
  };
  const assigned = await fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(assignment),
  });
  assert.equal(assigned.status, 200);
  assert.deepEqual((await assigned.json()).animalId, assignment.animalId);

  const newerTelemetry = { ...telemetry, battery: 83, latitude: 12.972, lastSeen: new Date().toISOString() };
  const updated = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newerTelemetry),
  });
  const device = (await updated.json()).device;
  assert.equal(device.animalId, assignment.animalId);
  assert.equal(device.animalName, assignment.animalName);
  assert.equal(device.species, assignment.species);
  assert.equal(device.imageUrl, assignment.imageUrl);
  assert.equal(device.battery, 83);

  const edited = { ...assignment, animalName: 'Shera Updated' };
  const editResponse = await fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(edited),
  });
  assert.equal((await editResponse.json()).animalName, edited.animalName);
  const animalListResponse = await fetchAsAdmin('/gps/animals');
  const animalList = await animalListResponse.json();
  assert.equal(animalListResponse.status, 200);
  assert.ok(animalList.items.some((animal) =>
    animal.animalId === assignment.animalId && animal.animalName === edited.animalName));
});

test('validates animal identifiers and species against the form options', async () => {
  const invalidId = await fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      animalId: 'invalid id',
      animalName: 'Animal',
      species: 'Tiger',
      gender: 'unknown-value',
    }),
  });
  assert.equal(invalidId.status, 400);
  assert.equal((await invalidId.json()).field, 'animalId');

  const invalidSpecies = await fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      animalId: 'WIS-ANIMAL-INVALID',
      animalName: 'Animal',
      species: 'Unlisted species',
    }),
  });
  assert.equal(invalidSpecies.status, 400);
  assert.equal((await invalidSpecies.json()).field, 'species');
});

test('updates animal catalogue details across linked device records', async () => {
  const updatedAnimal = {
    animalId: 'WIS-TGR-4821',
    animalName: 'Shera Registry Update',
    species: 'Tiger',
    breed: 'Bengal tiger',
    gender: 'Female',
    age: 7,
    weight: 124,
    imageUrl: '',
  };
  const response = await fetchAsAdmin(`/gps/animals/${updatedAnimal.animalId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updatedAnimal),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).animalName, updatedAnimal.animalName);
  const devices = await fetchAsAdmin('/gps/devices');
  const assignedDevice = (await devices.json()).items.find((item) => item.deviceId === telemetry.deviceId);
  assert.equal(assignedDevice.animalName, updatedAnimal.animalName);
  assert.equal(assignedDevice.weight, updatedAnimal.weight);
});

test('deletes animal details while preserving linked devices and GPS history', async () => {
  const response = await fetchAsAdmin('/gps/animals/WIS-TGR-4821', { method: 'DELETE' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true, animalId: 'WIS-TGR-4821' });

  const [deviceResponse, animalResponse, historyResponse] = await Promise.all([
    fetchAsAdmin('/gps/devices'),
    fetchAsAdmin('/gps/animals'),
    fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/history?limit=10`),
  ]);
  const device = (await deviceResponse.json()).items.find((item) => item.deviceId === telemetry.deviceId);
  assert.equal(device.animalId, null);
  assert.equal((await animalResponse.json()).items.some((animal) => animal.animalId === 'WIS-TGR-4821'), false);
  assert.equal((await historyResponse.json()).total, 2);
});

test('deletes a device and permanently removes its recorded GPS history', async () => {
  const deviceId = 'WIS-TEST-DELETE';
  const created = await fetch(`${baseUrl}/gps/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...telemetry, deviceId }),
  });
  assert.equal(created.status, 200);
  const assignment = await fetchAsAdmin(`/gps/devices/${deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      animalId: 'WIS-ORPHAN-ANIMAL',
      animalName: 'Unlinked Animal',
      species: 'Deer',
    }),
  });
  assert.equal(assignment.status, 200);

  const deleted = await fetchAsAdmin(`/gps/devices/${deviceId}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { deleted: true, deviceId });
  assert.equal(gpsDeviceModel.findById(deviceId), null);
  assert.deepEqual(await gpsDeviceModel.findHistory(deviceId), []);
  const animalList = await fetchAsAdmin('/gps/animals');
  const orphanedAnimal = (await animalList.json()).items.find((animal) => animal.animalId === 'WIS-ORPHAN-ANIMAL');
  assert.deepEqual(orphanedAnimal.deviceIds, []);
});

test('records location history and reports devices that have not sent telemetry', async () => {
  const response = await fetchAsAdmin(`/gps/devices/${telemetry.deviceId}/history?limit=10`);
  const history = await response.json();
  assert.equal(response.status, 200);
  assert.equal(history.deviceId, telemetry.deviceId);
  assert.equal(history.total, 2);
  assert.equal(history.items[0].latitude, telemetry.latitude);
  assert.equal(history.items[1].latitude, 12.972);
  assert.equal(history.statistics.fixCount, 2);
  assert.equal(history.statistics.averageSpeedMps, 0.6);
  assert.equal(history.statistics.maxSpeedMps, 0.6);

  const missingAssignment = await fetchAsAdmin('/gps/devices/WIS-UNKNOWN/assign', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ animalId: 'A-1', animalName: 'Animal', species: 'Tiger' }),
  });
  assert.equal(missingAssignment.status, 404);
});

test('marks cached devices offline after telemetry has been missing for 30 seconds', async () => {
  const staleDevice = {
    ...telemetry,
    deviceId: 'WIS-STALE-DEVICE',
    lastReceivedAt: new Date(Date.now() - 31_000).toISOString(),
  };
  await gpsDeviceModel.loadFromDatabase([staleDevice], []);
  await gpsDeviceModel.markStaleDevicesOffline();
  assert.equal(gpsDeviceModel.findById(staleDevice.deviceId).status, 'offline');
  assert.equal(gpsDeviceModel.toApiDevice(staleDevice).status, 'offline');
});

test('calculates GPS statistics by animal and date range and manages geofences', async () => {
  const deviceId = 'WIS-STATS-TEST';
  const animalId = 'WIS-STATS-ANIMAL';
  const start = Date.parse('2026-02-01T00:00:00.000Z');
  const coordinates = [
    [33.6844, 73.0479],
    [33.6854, 73.0479],
    [33.6854, 73.0489],
    [33.6844, 73.0489],
    [33.6844, 73.0479],
  ];
  for (let index = 0; index < coordinates.length; index += 1) {
    const response = await fetch(`${baseUrl}/gps/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...telemetry,
        deviceId,
        latitude: coordinates[index][0],
        longitude: coordinates[index][1],
        altitude: 500 + index * 5,
        lastSeen: new Date(start + index * 600_000).toISOString(),
      }),
    });
    assert.equal(response.status, 200);
  }
  const assignment = await fetchAsAdmin(`/gps/devices/${deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ animalId, animalName: 'Statistics Animal', species: 'Tiger' }),
  });
  assert.equal(assignment.status, 200);

  const geofence = await fetchAsAdmin('/gps/geofences/STATS-ZONE', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Statistics core',
      type: 'circle',
      center: { latitude: 33.6844, longitude: 73.0479 },
      radiusKm: 0.05,
    }),
  });
  assert.equal(geofence.status, 200);
  assert.equal((await geofence.json()).geofenceId, 'STATS-ZONE');

  const geofenceList = await fetchAsAdmin('/gps/geofences');
  assert.equal(geofenceList.status, 200);
  assert.ok((await geofenceList.json()).items.some((item) => item.geofenceId === 'STATS-ZONE'));

  const statisticsResponse = await fetchAsAdmin(
    `/gps/statistics?animalId=${animalId}&from=2026-02-01&to=2026-02-01&speedThresholdKmh=0.5&minStopMinutes=5&gridSizeKm=0.5`,
  );
  assert.equal(statisticsResponse.status, 200);
  const statistics = await statisticsResponse.json();
  assert.equal(statistics.filters.animalId, animalId);
  assert.deepEqual(statistics.filters.resolvedDeviceIds, [deviceId]);
  assert.equal(statistics.filters.from, '2026-02-01T00:00:00.000Z');
  assert.equal(statistics.filters.to, '2026-02-01T23:59:59.999Z');
  assert.equal(statistics.dataStatus, 'sufficient');
  assert.equal(statistics.raw.validFixCount, 5);
  assert.ok(statistics.raw.attributes.reportedSpeedMps.count === 5);
  assert.ok(statistics.calculated.movement.totalDistanceKm > 0);
  assert.ok(statistics.calculated.movement.averageSpeedKmh > 0);
  assert.ok(statistics.calculated.activity.activeTimeSeconds > 0);
  assert.ok(statistics.calculated.geography.homeRange.mcp100Km2 > 0);
  assert.ok(statistics.calculated.geography.homeRange.mcp95Km2 > 0);
  assert.ok(statistics.calculated.geography.heatmap.cellCount > 0);
  assert.equal(statistics.calculated.geography.geofenceCrossings.geofenceCount, 1);
  assert.equal(statistics.calculated.geography.geofenceCrossings.entryCount, 1);
  assert.equal(statistics.calculated.geography.geofenceCrossings.exitCount, 1);
  assert.equal(statistics.series.daily[0].period, '2026-02-01');

  const insufficientResponse = await fetchAsAdmin(
    `/gps/statistics?animalId=${animalId}&from=2030-01-01&to=2030-01-02`,
  );
  assert.equal(insufficientResponse.status, 200);
  const insufficient = await insufficientResponse.json();
  assert.equal(insufficient.dataStatus, 'insufficient');
  assert.equal(insufficient.message, 'Insufficient GPS data');

  const unknownAnimal = await fetchAsAdmin('/gps/statistics?animalId=WIS-UNKNOWN-ANIMAL');
  assert.equal(unknownAnimal.status, 404);
  assert.equal((await unknownAnimal.json()).field, 'animalId');
  const invalidThreshold = await fetchAsAdmin('/gps/statistics?speedThresholdKmh=-1');
  assert.equal(invalidThreshold.status, 400);
  assert.equal((await invalidThreshold.json()).field, 'speedThresholdKmh');
  const invalidDate = await fetchAsAdmin('/gps/statistics?from=not-a-date');
  assert.equal(invalidDate.status, 400);
  assert.equal((await invalidDate.json()).field, 'from');
  const unknownGeofence = await fetchAsAdmin('/gps/statistics?geofenceId=WIS-NO-GEOFENCE');
  assert.equal(unknownGeofence.status, 404);
  assert.equal((await unknownGeofence.json()).field, 'geofenceId');

  const deletedGeofence = await fetchAsAdmin('/gps/geofences/STATS-ZONE', { method: 'DELETE' });
  assert.equal(deletedGeofence.status, 200);
  assert.deepEqual(await deletedGeofence.json(), { deleted: true, geofenceId: 'STATS-ZONE' });
  const missingGeofence = await fetchAsAdmin('/gps/statistics?geofenceId=STATS-ZONE');
  assert.equal(missingGeofence.status, 404);
});

test('serves only the GPS dashboard and returns health status', async () => {
  const deniedDevices = await fetch(`${baseUrl}/gps/devices`);
  assert.equal(deniedDevices.status, 401);

  const homepage = await fetch(`${rootUrl}/`, {
    headers: { Cookie: adminCookie },
  });
  const html = await homepage.text();
  assert.equal(homepage.status, 200);
  assert.match(html, /<h1>WIS<\/h1>/);
  assert.match(html, /id="gpsMap"/);
  assert.match(html, /id="page-devices"/);
  assert.doesNotMatch(html, /Developer|Demo \+ Live Feeds|API Explorer|\/api\/animals/);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
});
