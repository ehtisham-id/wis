const documentDb = require('../data/documentDb');

const geofences = new Map();

function findAll() {
  return [...geofences.values()]
    .map((geofence) => ({ ...geofence }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function findById(geofenceId) {
  const geofence = geofences.get(geofenceId);
  return geofence ? { ...geofence } : null;
}

async function upsert(geofence) {
  const saved = await documentDb.upsertGpsGeofence(geofence);
  geofences.set(saved.geofenceId, { ...saved });
  return { ...saved };
}

async function remove(geofenceId) {
  const existing = geofences.get(geofenceId);
  if (!existing) return null;
  const deleted = await documentDb.deleteGpsGeofence(geofenceId);
  if (!deleted) return null;
  geofences.delete(geofenceId);
  return { ...existing };
}

function loadFromDatabase(savedGeofences) {
  geofences.clear();
  savedGeofences.forEach((geofence) => geofences.set(geofence.geofenceId, { ...geofence }));
}

module.exports = { findAll, findById, loadFromDatabase, remove, upsert };
