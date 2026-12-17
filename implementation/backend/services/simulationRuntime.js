const animalModel = require('../models/animalModel');
const zoneModel = require('../models/zoneModel');
const mobileTrackers = require('../data/mobileTrackers');
const { createAnimalSimulator } = require('./animalSimulationService');

const simulator = createAnimalSimulator({
  animalModel,
  zoneModel,
  excludedAnimalIds: new Set(mobileTrackers.map((tracker) => tracker.animalId)),
});
let running = false;

async function start() {
  if (running) return;
  running = true;
  try {
    await simulator.start();
  } catch (error) {
    running = false;
    throw error;
  }
}

function stop() {
  if (!running) return;
  simulator.stop();
  running = false;
}

async function setRunning(value) {
  if (value) await start();
  else stop();
  return getStatus();
}

function getStatus() {
  return { running };
}

module.exports = { getStatus, setRunning, start, stop };
