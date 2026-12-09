const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createAnimalSimulator } = require('../services/animalSimulationService');
const { getHeartRateRange } = require('../services/animalPhysiologyService');

test('animals feed, then walk to random nearby waypoints, then rest', async () => {
  let currentTime = 0;
  const animal = {
    id: 'MARK-001',
    species: 'Markhor',
    zoneId: 'zone1',
    lat: 35.90,
    lng: 71.79,
    targetLat: 35.90,
    targetLng: 71.79,
    speed: 0,
    hr: 72,
    behavior: 'BROWSING',
  };
  const zone = {
    id: 'zone1',
    bounds: [[35.89, 71.78], [35.91, 71.80]],
  };
  const history = [];
  const animalModel = {
    findAll: () => [animal],
    update: (id, changes) => Object.assign(animal, changes),
    appendMovement: (id, point) => history.push(point),
  };
  const zoneModel = { findById: () => zone };
  const simulator = createAnimalSimulator({
    animalModel,
    zoneModel,
    random: () => 0.2,
    now: () => currentTime,
  });

  await simulator.start();
  try {
    for (currentTime = 1_000; currentTime <= 24_000; currentTime += 1_000) {
      await simulator.tick(currentTime);
    }
    assert.equal(animal.behavior, 'BROWSING');
    assert.equal(animal.speed, 0);
    const restingHeartRate = animal.hr;
    const [restingMinimum, restingMaximum] = getHeartRateRange(animal.species);
    assert.ok(restingHeartRate < 72);
    assert.ok(restingHeartRate >= restingMinimum && restingHeartRate <= restingMaximum);

    currentTime = 25_000;
    await simulator.tick(currentTime);
    assert.equal(animal.behavior, 'WALKING');
    assert.ok(animal.speed > 0);
    assert.ok(animal.speed <= 2.5);
    assert.notEqual(animal.lat, 35.90);
    assert.ok(animal.hr > restingHeartRate);
    const [, walkingMaximum] = getHeartRateRange(animal.species, true);
    assert.ok(animal.hr <= walkingMaximum);

    for (currentTime = 26_000; currentTime <= 30_000; currentTime += 1_000) {
      await simulator.tick(currentTime);
    }
    const [walkingMinimum] = getHeartRateRange(animal.species, true);
    assert.ok(animal.hr >= walkingMinimum);

    for (currentTime = 31_000; currentTime <= 40_000; currentTime += 1_000) {
      await simulator.tick(currentTime);
    }
    assert.equal(animal.behavior, 'RESTING');
    assert.ok(history.length > 1);
    assert.ok(animal.lat >= zone.bounds[0][0] && animal.lat <= zone.bounds[1][0]);
    assert.ok(animal.lng >= zone.bounds[0][1] && animal.lng <= zone.bounds[1][1]);
  } finally {
    simulator.stop();
  }
});
