const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createAnimalSimulator } = require('../services/animalSimulationService');

test('animals feed, then walk to random nearby waypoints, then rest', async () => {
  let currentTime = 0;
  const animal = {
    id: 'COW-001',
    species: 'Cow',
    zoneId: 'zone1',
    lat: 33.706,
    lng: 73.04,
    targetLat: 33.706,
    targetLng: 73.04,
    speed: 0,
    hr: 72,
    behavior: 'GRAZING',
  };
  const zone = {
    id: 'zone1',
    bounds: [[33.7, 73.03], [33.712, 73.05]],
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
    assert.equal(animal.behavior, 'GRAZING');
    assert.equal(animal.speed, 0);
    const restingHeartRate = animal.hr;

    currentTime = 25_000;
    await simulator.tick(currentTime);
    assert.equal(animal.behavior, 'WALKING');
    assert.ok(animal.speed > 0);
    assert.ok(animal.speed <= 1.6);
    assert.notEqual(animal.lat, 33.706);
    assert.ok(animal.hr > restingHeartRate);
    assert.ok(animal.hr >= 48 && animal.hr <= 110);

    for (currentTime = 26_000; currentTime <= 40_000; currentTime += 1_000) {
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
