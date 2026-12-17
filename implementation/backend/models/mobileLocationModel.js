const documentDb = require('../data/documentDb');

const locationId = 'MOBILE-GPS';
let latestLocation = null;

async function save(attributes) {
  const location = {
    ...attributes,
    id: locationId,
    receivedAt: new Date().toISOString(),
  };
  await documentDb.upsertRecord('mobile_locations', locationId, location);
  latestLocation = location;
  return location;
}

async function findLatest() {
  const persistedLocation = await documentDb.findRecord('mobile_locations', locationId);
  if (persistedLocation) latestLocation = persistedLocation;
  return latestLocation;
}

module.exports = { findLatest, save };
