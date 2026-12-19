const documentDb = require('../data/documentDb');

const devices = new Map();
const locationHistory = new Map();

function findAll() {
  return [...devices.values()]
    .sort((left, right) => Date.parse(right.lastSeen) - Date.parse(left.lastSeen))
    .map((device) => ({ ...device }));
}

function findById(deviceId) {
  const device = devices.get(deviceId);
  return device ? { ...device } : null;
}

async function saveTelemetry(deviceId, telemetry) {
  const saved = await documentDb.upsertGpsTelemetry(deviceId, telemetry);
  devices.set(deviceId, { ...(devices.get(deviceId) || {}), ...saved });
  const point = {
    deviceId,
    lastSeen: telemetry.lastSeen,
    latitude: telemetry.latitude,
    longitude: telemetry.longitude,
    accuracy: telemetry.accuracy,
    altitude: telemetry.altitude,
    speed: telemetry.speed,
    heading: telemetry.heading,
    isSimulatedOffset: telemetry.isSimulatedOffset,
    source: telemetry.source,
  };
  await documentDb.appendGpsLocation(point);
  const history = locationHistory.get(deviceId) || [];
  history.push(point);
  locationHistory.set(deviceId, history);
  return findById(deviceId);
}

async function assignAnimal(deviceId, assignment) {
  let saved = await documentDb.updateGpsAssignment(deviceId, assignment);
  if (!saved) {
    const current = devices.get(deviceId);
    if (documentDb.getDatabase() || !current) return null;
    saved = { ...current, ...assignment };
  }
  devices.set(deviceId, { ...saved });
  return findById(deviceId);
}

async function findHistory(deviceId, limit = 500) {
  const persisted = await documentDb.findGpsHistory(deviceId, limit);
  const points = persisted || locationHistory.get(deviceId) || [];
  return points.slice(-limit).map((point) => ({ ...point }));
}

async function loadFromDatabase(savedDevices, savedHistory) {
  devices.clear();
  locationHistory.clear();
  savedDevices.forEach((device) => devices.set(device.deviceId, { ...device }));
  savedHistory.forEach(({ deviceId, points }) => locationHistory.set(deviceId, points));
}

function toApiDevice(device) {
  return {
    deviceId: device.deviceId,
    animalId: device.animalId || null,
    animalName: device.animalName || null,
    species: device.species || null,
    animal: device.animalName || 'Unassigned',
    type: device.type,
    battery: device.battery,
    signal: device.signal,
    status: device.status,
    lastSeen: device.lastSeen,
    latitude: device.latitude,
    longitude: device.longitude,
    accuracy: device.accuracy,
    altitude: device.altitude,
    speed: device.speed,
    heading: device.heading,
    isSimulatedOffset: device.isSimulatedOffset,
    source: device.source,
    breed: device.breed || null,
    gender: device.gender || null,
    age: device.age ?? null,
    weight: device.weight ?? null,
    imageUrl: device.imageUrl || null,
  };
}

module.exports = { assignAnimal, findAll, findById, findHistory, loadFromDatabase, saveTelemetry, toApiDevice };
