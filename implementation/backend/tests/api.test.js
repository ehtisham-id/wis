const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');

let server;
let baseUrl;

const telemetry = {
  deviceId: 'WIS-TEST-4821',
  type: 'Mobile Beacon',
  battery: 87,
  signal: 'Strong',
  status: 'online',
  lastSeen: '2026-12-19T07:18:00Z',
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
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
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
    fetch(`${baseUrl}/gps/devices`),
    fetch(`${baseUrl}/gps/locations`),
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
  const assigned = await fetch(`${baseUrl}/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(assignment),
  });
  assert.equal(assigned.status, 200);
  assert.deepEqual((await assigned.json()).animalId, assignment.animalId);

  const newerTelemetry = { ...telemetry, battery: 83, latitude: 12.972, lastSeen: '2026-12-19T07:19:00Z' };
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

  const edited = { ...assignment, animalName: 'Shera Updated', species: 'Bengal tiger' };
  const editResponse = await fetch(`${baseUrl}/gps/devices/${telemetry.deviceId}/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(edited),
  });
  assert.equal((await editResponse.json()).animalName, edited.animalName);
});

test('records location history and reports devices that have not sent telemetry', async () => {
  const response = await fetch(`${baseUrl}/gps/devices/${telemetry.deviceId}/history?limit=10`);
  const history = await response.json();
  assert.equal(response.status, 200);
  assert.equal(history.deviceId, telemetry.deviceId);
  assert.equal(history.total, 2);
  assert.equal(history.items[0].latitude, telemetry.latitude);
  assert.equal(history.items[1].latitude, 12.972);

  const missingAssignment = await fetch(`${baseUrl}/gps/devices/WIS-UNKNOWN/assign`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ animalId: 'A-1', animalName: 'Animal', species: 'Tiger' }),
  });
  assert.equal(missingAssignment.status, 404);
});

test('serves only the GPS dashboard and returns health status', async () => {
  const homepage = await fetch(baseUrl.replace('/api', '/'));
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
