const { getHeartRateRange } = require('./animalPhysiologyService');

const feedingBehaviors = {
  'Punjab Urial': 'GRAZING',
  Markhor: 'BROWSING',
  'Snow Leopard': 'RESTING',
  'Himalayan Brown Bear': 'FORAGING',
  'Sindh Ibex': 'GRAZING',
  Chinkara: 'GRAZING',
  Tiger: 'RESTING',
  Lion: 'RESTING',
};

const speedRangesMetersPerSecond = {
  'Punjab Urial': [0.5, 2.5],
  Markhor: [0.5, 2.5],
  'Snow Leopard': [0.5, 3],
  'Himalayan Brown Bear': [0.3, 2],
  'Sindh Ibex': [0.5, 2.5],
  Chinkara: [0.8, 3.5],
  Tiger: [0.5, 4],
  Lion: [0.5, 4],
};

function randomBetween(random, minimum, maximum) {
  return minimum + random() * (maximum - minimum);
}

function randomWaypoint(zone, random) {
  const [[south, west], [north, east]] = zone.bounds;
  const margin = 0.1;
  return {
    lat: randomBetween(random, south + (north - south) * margin, north - (north - south) * margin),
    lng: randomBetween(random, west + (east - west) * margin, east - (east - west) * margin),
  };
}

function createAnimalSimulator({
  animalModel,
  zoneModel,
  random = Math.random,
  now = Date.now,
  tickIntervalMs = 1000,
  excludedAnimalIds = new Set(),
}) {
  const states = new Map();
  let interval = null;
  let lastTickAt = null;
  let ticking = false;

  async function initializeAnimal(animal, at) {
    const state = {
      phase: 'feeding',
      nextTransitionAt: at + randomBetween(random, 20_000, 45_000),
      lastHistoryAt: at,
      heartRatePhase: null,
      nextHeartRateTargetAt: at,
      heartRateTarget: animal.hr,
    };
    states.set(animal.id, state);
    await animalModel.update(animal.id, {
      behavior: feedingBehaviors[animal.species] || 'FORAGING',
      speed: 0,
      targetLat: animal.lat,
      targetLng: animal.lng,
    });
    await animalModel.appendMovement(animal.id, {
      lat: animal.lat,
      lng: animal.lng,
      time: new Date(at).toISOString(),
      speed: 0,
      activity: feedingBehaviors[animal.species] || 'FORAGING',
    });
    return state;
  }

  async function transition(animal, state, at) {
    if (state.phase === 'feeding') {
      const zone = zoneModel.findById(animal.zoneId);
      if (!zone) return;
      const waypoint = randomWaypoint(zone, random);
      const [minimumSpeed, maximumSpeed] = speedRangesMetersPerSecond[animal.species] || [0.5, 2];
      state.phase = 'walking';
      state.nextTransitionAt = at + randomBetween(random, 12_000, 25_000);
      await animalModel.update(animal.id, {
        behavior: 'WALKING',
        speed: randomBetween(random, minimumSpeed, maximumSpeed),
        targetLat: waypoint.lat,
        targetLng: waypoint.lng,
      });
      return;
    }

    if (state.phase === 'walking') {
      state.phase = 'resting';
      state.nextTransitionAt = at + randomBetween(random, 15_000, 30_000);
      await animalModel.update(animal.id, {
        behavior: 'RESTING',
        speed: 0,
        targetLat: animal.lat,
        targetLng: animal.lng,
      });
      return;
    }

    state.phase = 'feeding';
    state.nextTransitionAt = at + randomBetween(random, 20_000, 45_000);
    await animalModel.update(animal.id, {
      behavior: feedingBehaviors[animal.species] || 'FORAGING',
      speed: 0,
      targetLat: animal.lat,
      targetLng: animal.lng,
    });
  }

  async function moveAnimal(animal, zone, elapsedSeconds) {
    const northMeters = (animal.targetLat - animal.lat) * 111_320;
    const eastMeters = (animal.targetLng - animal.lng) * 111_320 * Math.cos(animal.lat * Math.PI / 180);
    const distanceMeters = Math.hypot(northMeters, eastMeters);
    if (distanceMeters < 0.5) {
      const waypoint = randomWaypoint(zone, random);
      await animalModel.update(animal.id, { targetLat: waypoint.lat, targetLng: waypoint.lng });
      return;
    }

    const travelMeters = Math.min(distanceMeters, animal.speed * elapsedSeconds);
    const fraction = travelMeters / distanceMeters;
    const latitude = animal.lat + (northMeters * fraction) / 111_320;
    const longitude = animal.lng + (eastMeters * fraction) /
      (111_320 * Math.cos(animal.lat * Math.PI / 180));
    await animalModel.update(animal.id, { lat: latitude, lng: longitude });
  }

  async function updateHeartRate(animal, state, elapsedSeconds, at) {
    if (elapsedSeconds <= 0) return;
    const walking = state.phase === 'walking';
    const [minimum, maximum] = getHeartRateRange(animal.species, walking);
    if (state.heartRatePhase !== state.phase || at >= state.nextHeartRateTargetAt) {
      const range = maximum - minimum;
      const lower = minimum + range * (walking ? 0.4 : 0.35);
      const upper = minimum + range * (walking ? 0.75 : 0.65);
      state.heartRateTarget = randomBetween(random, lower, upper);
      state.heartRatePhase = state.phase;
      state.nextHeartRateTargetAt = at + randomBetween(random, 8_000, 16_000);
    }
    const responseSeconds = walking ? 7 : 20;
    const smoothing = 1 - Math.exp(-elapsedSeconds / responseSeconds);
    const variation = randomBetween(random, -0.5, 0.5);
    const [restingMinimum] = getHeartRateRange(animal.species);
    const [, walkingMaximum] = getHeartRateRange(animal.species, true);
    const heartRate = Math.max(restingMinimum, Math.min(walkingMaximum,
      animal.hr + (state.heartRateTarget - animal.hr) * smoothing + variation));
    await animalModel.update(animal.id, { hr: Number(heartRate.toFixed(1)) });
  }

  async function tick(at = now()) {
    if (ticking) return;
    ticking = true;
    try {
      const elapsedSeconds = lastTickAt === null
        ? 0
        : Math.min(Math.max(at - lastTickAt, 0), 5_000) / 1_000;
      lastTickAt = at;

      for (const animal of animalModel.findAll()) {
        if (excludedAnimalIds.has(animal.id)) continue;
        const zone = zoneModel.findById(animal.zoneId);
        if (!zone) continue;
        let state = states.get(animal.id);
        if (!state) state = await initializeAnimal(animal, at);
        if (at >= state.nextTransitionAt) await transition(animal, state, at);
        await updateHeartRate(animal, state, elapsedSeconds, at);
        if (state.phase === 'walking' && elapsedSeconds > 0) {
          await moveAnimal(animal, zone, elapsedSeconds);
        }
        if (at - state.lastHistoryAt >= 5_000) {
          await animalModel.appendMovement(animal.id, {
            lat: animal.lat,
            lng: animal.lng,
            time: new Date(at).toISOString(),
            speed: animal.speed,
            activity: animal.behavior,
          });
          state.lastHistoryAt = at;
        }
      }
    } finally {
      ticking = false;
    }
  }

  async function start() {
    if (interval) return;
    lastTickAt = now();
    for (const animal of animalModel.findAll()) {
      if (excludedAnimalIds.has(animal.id)) continue;
      await initializeAnimal(animal, lastTickAt);
    }
    interval = setInterval(() => {
      tick().catch((error) => console.error('Animal simulation update failed:', error.message));
    }, tickIntervalMs);
    interval.unref();
  }

  function stop() {
    if (interval) clearInterval(interval);
    interval = null;
    lastTickAt = null;
  }

  return { start, stop, tick };
}

module.exports = { createAnimalSimulator };
