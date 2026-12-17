const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');
const simulationRuntime = require('../services/simulationRuntime');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  simulationRuntime.stop();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('lists and filters seeded animals with cursor pagination', async () => {
  const homepage = await fetch(baseUrl.replace('/api', '/'));
  assert.equal(homepage.status, 200);
  assert.match(await homepage.text(), /<h1>WIS<\/h1>/);
  const frontendScript = await fetch(baseUrl.replace('/api', '/scripts/dashboard.js'));
  assert.equal(frontendScript.status, 200);
  assert.match(await frontendScript.text(), /\/api\/animals\?limit=100/);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');

  const firstPage = await fetch(`${baseUrl}/animals?limit=2`);
  assert.equal(firstPage.status, 200);
  const page = await firstPage.json();
  assert.equal(page.total, 11);
  assert.equal(page.items.length, 2);
  assert.ok(page.nextCursor);

  const secondPage = await fetch(`${baseUrl}/animals?limit=2&cursor=${encodeURIComponent(page.nextCursor)}`);
  const next = await secondPage.json();
  assert.equal(next.items.length, 2);
  assert.notEqual(next.items[0].id, page.items[0].id);

  const filtered = await fetch(`${baseUrl}/animals?species=chinkara&search=chinkara`);
  const filteredBody = await filtered.json();
  assert.equal(filteredBody.total, 1);
  assert.equal(filteredBody.items[0].id, 'CHIN-001');
  assert.equal(filteredBody.items[0].species, 'Chinkara');
  const zones = await fetch(`${baseUrl}/zones`);
  const zoneItems = (await zones.json()).items;
  assert.equal(zoneItems.find((zone) => zone.id === 'zone6').name, 'Lal Suhanra National Park');
  assert.deepEqual(
    zoneItems.find((zone) => zone.id === filteredBody.items[0].zoneId).center,
    { lat: 29.3, lng: 71.9 },
  );
  const allAnimalsResponse = await fetch(`${baseUrl}/animals?limit=100`);
  const allAnimals = (await allAnimalsResponse.json()).items;
  assert.deepEqual(allAnimals.map((animal) => animal.species), [
    'Punjab Urial', 'Markhor', 'Snow Leopard', 'Himalayan Brown Bear', 'Sindh Ibex', 'Chinkara', 'Tiger', 'Lion',
    'Dog', 'Cat', 'Cow',
  ]);
  for (const [index, animal] of allAnimals.entries()) {
    const habitat = zoneItems.find((zone) => zone.id === animal.zoneId);
    assert.ok(habitat, `${animal.id} should reference a known protected area`);
    if (index < 6) assert.deepEqual({ lat: animal.lat, lng: animal.lng }, habitat.center);
    assert.ok(animal.lat >= habitat.bounds[0][0] && animal.lat <= habitat.bounds[1][0]);
    assert.ok(animal.lng >= habitat.bounds[0][1] && animal.lng <= habitat.bounds[1][1]);
  }
  assert.equal(zoneItems.find((zone) => zone.id === 'zone7').name, 'Karachi Zoo');
  assert.deepEqual(zoneItems.find((zone) => zone.id === 'zone7').center, { lat: 24.876228, lng: 67.023203 });
  assert.equal(zoneItems.find((zone) => zone.id === 'zone8').name, 'Quaid-i-Azam University (QAU)');
});

test('returns history, observations, alerts, zones, and analytics in API shapes', async () => {
  const [detail, history, observations, alerts, zones, analytics] = await Promise.all([
    fetch(`${baseUrl}/animals/MARK-001`),
    fetch(`${baseUrl}/animals/MARK-001/history?limit=5`),
    fetch(`${baseUrl}/observations?animalId=MARK-001`),
    fetch(`${baseUrl}/alerts?status=Open`),
    fetch(`${baseUrl}/zones`),
    fetch(`${baseUrl}/analytics`),
  ]);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).id, 'MARK-001');
  const historyBody = await history.json();
  assert.equal(historyBody.points.length, 5);
  assert.equal(typeof historyBody.summary.distanceKm, 'number');
  assert.equal((await observations.json()).items.length, 24);
  const heartRateOnly = await fetch(`${baseUrl}/observations?animalId=MARK-001&metric=hr`);
  const heartRatePoint = (await heartRateOnly.json()).items[0];
  assert.equal(heartRatePoint.temperature, null);
  assert.equal(typeof heartRatePoint.heartRate, 'number');
  assert.ok((await alerts.json()).items.every((item) => item.status === 'Open'));
  assert.equal((await zones.json()).items.length, 8);
  const analyticsBody = await analytics.json();
  assert.equal(analyticsBody.totalAnimals, 11);
  assert.equal(analyticsBody.healthy, 11);
  assert.equal(typeof analyticsBody.speciesCounts.Markhor, 'number');
});

test('accepts device-specific GPS updates, validates coordinates, and exposes the latest fix', async () => {
  const timestamp = '2026-12-16T23:30:00Z';
  const response = await fetch(`${baseUrl}/location/DOG-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      latitude: 37.421998,
      longitude: -122.084,
      accuracy: 12.5,
      timestamp,
    }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  const body = await response.json();
  assert.equal(body.accepted, true);
  assert.equal(body.location.deviceId, 'DOG-001');
  assert.deepEqual(
    {
      latitude: body.location.latitude,
      longitude: body.location.longitude,
      accuracy: body.location.accuracy,
      timestamp: body.location.timestamp,
    },
    { latitude: 37.421998, longitude: -122.084, accuracy: 12.5, timestamp },
  );
  assert.equal(typeof body.location.receivedAt, 'string');

  const latest = await fetch(`${baseUrl}/location`);
  assert.deepEqual((await latest.json()).location, body.location);
  const locations = await fetch(`${baseUrl}/locations`);
  const profiles = (await locations.json()).items;
  assert.deepEqual(profiles.map((item) => item.deviceId), ['DOG-001', 'CAT-001', 'COW-001']);
  assert.deepEqual(profiles[0].location, body.location);

  const dogAnimal = await (await fetch(`${baseUrl}/animals/DOG-001`)).json();
  assert.equal(dogAnimal.lat, 37.421998);
  assert.equal(dogAnimal.lng, -122.084);
  assert.equal(dogAnimal.gpsFix, true);
  assert.equal(dogAnimal.behavior, 'RESTING');
  const dogHistory = await (await fetch(`${baseUrl}/animals/DOG-001/history?limit=5`)).json();
  assert.equal(dogHistory.points.at(-1).lat, 37.421998);
  assert.equal(dogHistory.points.at(-1).lng, -122.084);

  const missingDeviceId = await fetch(`${baseUrl}/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude: 0, longitude: 0 }),
  });
  assert.equal(missingDeviceId.status, 400);
  assert.equal((await missingDeviceId.json()).field, 'deviceId');

  const coordinatesOnly = await fetch(`${baseUrl}/location/CAT-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude: 0, longitude: 0 }),
  });
  assert.equal(coordinatesOnly.status, 200);
  const minimalLocation = (await coordinatesOnly.json()).location;
  assert.equal(minimalLocation.accuracy, null);
  assert.ok(Number.isFinite(Date.parse(minimalLocation.timestamp)));

  const invalidCases = [
    [{ latitude: 91, longitude: 0 }, 'latitude'],
    [{ latitude: 0, longitude: -181 }, 'longitude'],
    [{ latitude: 0, longitude: 0, accuracy: -1 }, 'accuracy'],
    [{ latitude: 0, longitude: 0, timestamp: 'yesterday' }, 'timestamp'],
  ];
  for (const [payload, field] of invalidCases) {
    const invalid = await fetch(`${baseUrl}/location/DOG-001`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).field, field);
  }
});

test('routes GPS feeds to Dog, Cat, and Cow by endpoint path', async () => {
  const feeds = [
    { deviceId: 'DOG-001', latitude: 31.5497, longitude: 74.3436 },
    { deviceId: 'CAT-001', latitude: 24.8607, longitude: 67.0011 },
    { deviceId: 'COW-001', latitude: 33.6844, longitude: 73.0479 },
  ];

  for (const feed of feeds) {
    const response = await fetch(`${baseUrl}/location/${feed.deviceId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: feed.latitude, longitude: feed.longitude, accuracy: 8.2 }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).location.deviceId, feed.deviceId);
  }

  const response = await fetch(`${baseUrl}/locations`);
  assert.equal(response.status, 200);
  const { items } = await response.json();
  assert.deepEqual(items.map((item) => item.deviceId), ['DOG-001', 'CAT-001', 'COW-001']);
  feeds.forEach((feed, index) => {
    assert.equal(items[index].location.latitude, feed.latitude);
    assert.equal(items[index].location.longitude, feed.longitude);
  });

  const unknownDevice = await fetch(`${baseUrl}/location/UNKNOWN-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude: 0, longitude: 0 }),
  });
  assert.equal(unknownDevice.status, 400);
  assert.equal((await unknownDevice.json()).field, 'deviceId');
});

test('accepts lat/lng aliases and deviceId from query or header', async () => {
  const aliasResponse = await fetch(`${baseUrl}/location/CAT-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: 24.8607, lng: 67.0011, accuracy: 4.5 }),
  });
  assert.equal(aliasResponse.status, 200);
  assert.equal((await aliasResponse.json()).location.deviceId, 'CAT-001');

  const queryResponse = await fetch(`${baseUrl}/location?deviceId=COW-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude: 33.6844, longitude: 73.0479 }),
  });
  assert.equal(queryResponse.status, 200);
  assert.equal((await queryResponse.json()).location.deviceId, 'COW-001');

  const headerResponse = await fetch(`${baseUrl}/location`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-ID': 'dog-001',
    },
    body: JSON.stringify({ lat: 31.5497, lng: 74.3436 }),
  });
  assert.equal(headerResponse.status, 200);
  assert.equal((await headerResponse.json()).location.deviceId, 'DOG-001');

  const idResponse = await fetch(`${baseUrl}/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'cow-001', latitude: 33.6845, longitude: 73.0480 }),
  });
  assert.equal(idResponse.status, 200);
  assert.equal((await idResponse.json()).location.deviceId, 'COW-001');

  const timestampResponse = await fetch(`${baseUrl}/location/CAT-001`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      latitude: 24.8608,
      longitude: 67.0012,
      timestamp: '2026-12-17T10:00:00',
    }),
  });
  assert.equal(timestampResponse.status, 200);
  assert.equal((await timestampResponse.json()).location.timestamp, '2026-12-17T10:00:00Z');
});

test('creates prototype entities, updates tasks, and validates request bodies', async () => {
  const animalResponse = await fetch(`${baseUrl}/animals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      species: 'Markhor', name: 'New Markhor', breed: 'Kashmir markhor', gender: 'Unknown',
      age: 1, weight: 30, zoneId: 'zone1',
    }),
  });
  assert.equal(animalResponse.status, 201);
  const animal = await animalResponse.json();
  assert.equal(animal.id, 'MARK-002');
  assert.equal(typeof animal.createdAt, 'string');

  const incidentResponse = await fetch(`${baseUrl}/incidents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'Observation', animal: null, zoneId: 'zone1', description: 'Test incident' }),
  });
  assert.equal(incidentResponse.status, 201);
  assert.equal((await incidentResponse.json()).zone, 'Margalla Hills National Park');

  const taskResponse = await fetch(`${baseUrl}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Test task', zone: 'Zone 1', priority: 'low', due: '5:00 PM' }),
  });
  assert.equal(taskResponse.status, 201);
  const task = await taskResponse.json();
  const patchResponse = await fetch(`${baseUrl}/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done: true }),
  });
  assert.equal((await patchResponse.json()).done, true);

  const invalid = await fetch(`${baseUrl}/animals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Missing fields' }),
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).field, 'species');
});

test('lists and creates tasks, devices, users, and zones', async () => {
  const taskListResponse = await fetch(`${baseUrl}/tasks`);
  const taskList = await taskListResponse.json();
  assert.equal(taskList.total, taskList.items.length);
  assert.ok(taskList.total >= 7);

  const requests = [
    ['/devices', { id: 'TEST-DEVICE', animal: null, type: 'Camera Trap' }],
    ['/users', { name: 'Test User', email: 'test@example.org', role: 'Researcher' }],
    ['/zones', {
      name: 'Test Zone', color: '#123456', center: { lat: 1, lng: 2 },
      bounds: [[0, 1], [1, 2]],
    }],
  ];
  for (const [path, body] of requests) {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 201);
  }

  const [devices, users, zones] = await Promise.all([
    fetch(`${baseUrl}/devices`),
    fetch(`${baseUrl}/users`),
    fetch(`${baseUrl}/zones`),
  ]);
  assert.equal((await devices.json()).total, 9);
  const userItems = (await users.json()).items;
  assert.equal(userItems.length, 6);
  assert.deepEqual(
    new Set(userItems.map((user) => user.role)),
    new Set(['Admin', 'Data Entry Operator', 'Researcher', 'Government Official', 'Developer']),
  );
  assert.equal((await zones.json()).items.length, 9);

  const unsupportedRole = await fetch(`${baseUrl}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Unsupported Role', email: 'role@example.org', role: 'Field Officer' }),
  });
  assert.equal(unsupportedRole.status, 400);
  assert.equal((await unsupportedRole.json()).field, 'role');
});

test('reads and updates simulator status through the API', async () => {
  const initial = await fetch(`${baseUrl}/simulation`);
  assert.equal((await initial.json()).running, false);

  const started = await fetch(`${baseUrl}/simulation`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ running: true }),
  });
  assert.equal((await started.json()).running, true);

  const invalid = await fetch(`${baseUrl}/simulation`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ running: 'yes' }),
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).field, 'running');
});
