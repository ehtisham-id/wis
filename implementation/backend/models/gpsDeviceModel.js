const documentDb = require('../data/documentDb');
const { logEvent } = require('../services/eventLogger');

const devices = new Map();
const locationHistory = new Map();
const offlineAfterMs = 30_000;

function isStale(device, now = Date.now()) {
  const lastSignal = Date.parse(device.lastReceivedAt || device.lastSeen);
  return Number.isFinite(lastSignal) && now - lastSignal >= offlineAfterMs;
}

function findAll() {
  return [...devices.values()]
    .sort((left, right) => Date.parse(right.lastSeen) - Date.parse(left.lastSeen))
    .map((device) => ({ ...device }));
}

function findById(deviceId) {
  const device = devices.get(deviceId);
  return device ? { ...device } : null;
}

async function markStaleDevicesOffline() {
  const staleDevices = findAll().filter((device) => device.status !== 'offline' && isStale(device));
  if (!staleDevices.length) return 0;

  const deviceIds = staleDevices.map((device) => device.deviceId);
  const cutoff = new Date(Date.now() - offlineAfterMs).toISOString();
  await documentDb.markGpsDevicesOffline(deviceIds, cutoff);
  staleDevices.forEach((device) => {
    const current = devices.get(device.deviceId);
    if (current && current.status !== 'offline' && isStale(current)) {
      devices.set(device.deviceId, { ...current, status: 'offline' });
    }
  });
  logEvent('info', 'gps.devices.marked_offline', {
    count: deviceIds.length,
    deviceIds,
  });
  return staleDevices.length;
}

async function saveTelemetry(deviceId, telemetry) {
  const receivedTelemetry = { ...telemetry, lastReceivedAt: new Date().toISOString() };
  const saved = await documentDb.upsertGpsTelemetry(deviceId, receivedTelemetry);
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

function updateAnimalAssignments(animal) {
  devices.forEach((device) => {
    if (device.animalId === animal.animalId) {
      devices.set(device.deviceId, { ...device, ...animal });
    }
  });
}

function clearAnimalAssignmentsFromCache(animalId) {
  const fields = ['animalId', 'animalName', 'species', 'breed', 'gender', 'age', 'weight', 'imageUrl'];
  devices.forEach((device) => {
    if (device.animalId === animalId) {
      const unassigned = { ...device };
      fields.forEach((field) => delete unassigned[field]);
      devices.set(device.deviceId, unassigned);
    }
  });
}

async function clearAnimalAssignments(animalId) {
  await documentDb.clearGpsAnimalAssignments(animalId);
  clearAnimalAssignmentsFromCache(animalId);
}

async function deleteDevice(deviceId) {
  const device = devices.get(deviceId);
  if (!device) return null;
  const deleted = await documentDb.deleteGpsDeviceAndHistory(deviceId);
  if (!deleted) return null;
  devices.delete(deviceId);
  locationHistory.delete(deviceId);
  return { ...device };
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
  const status = device.status === 'offline' || isStale(device) ? 'offline' : device.status;
  return {
    deviceId: device.deviceId,
    animalId: device.animalId || null,
    animalName: device.animalName || null,
    species: device.species || null,
    animal: device.animalName || 'Unassigned',
    type: device.type,
    battery: device.battery,
    signal: device.signal,
    status,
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

module.exports = {
  assignAnimal,
  clearAnimalAssignments,
  deleteDevice,
  findAll,
  findById,
  findHistory,
  loadFromDatabase,
  markStaleDevicesOffline,
  saveTelemetry,
  toApiDevice,
  updateAnimalAssignments,
};
