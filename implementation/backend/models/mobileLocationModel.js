const documentDb = require('../data/documentDb');

const legacyLocationId = 'MOBILE-GPS';
const locations = new Map();

async function save(attributes) {
  const deviceId = attributes.deviceId || legacyLocationId;
  const location = {
    ...attributes,
    deviceId,
    id: deviceId,
    receivedAt: new Date().toISOString(),
  };
  await documentDb.upsertRecord('mobile_locations', deviceId, location);
  locations.set(deviceId, location);
  return location;
}

async function findByDeviceId(deviceId) {
  const persistedLocation = await documentDb.findRecord('mobile_locations', deviceId);
  if (persistedLocation) {
    locations.set(deviceId, persistedLocation);
    return persistedLocation;
  }
  return locations.get(deviceId) || null;
}

async function findLatest() {
  const records = await Promise.all(
    [...locations.keys(), legacyLocationId].filter((id, index, ids) => ids.indexOf(id) === index)
      .map(findByDeviceId),
  );
  return records
    .filter(Boolean)
    .sort((left, right) => Date.parse(right.receivedAt) - Date.parse(left.receivedAt))[0] || null;
}

module.exports = { findByDeviceId, findLatest, save };
