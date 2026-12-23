const gpsService = require('../services/gpsService');

async function receiveTelemetry(req, res) {
  res.status(200).json({ accepted: true, device: await gpsService.saveTelemetry(req.body) });
}

function listDevices(req, res) {
  res.json(gpsService.listDevices());
}

function listAnimals(req, res) {
  res.json(gpsService.listAnimals());
}

async function assignAnimal(req, res) {
  res.json(await gpsService.assignAnimal(req.params.deviceId, req.body));
}

async function updateAnimal(req, res) {
  res.json(await gpsService.updateAnimal(req.params.animalId, req.body));
}

async function deleteAnimal(req, res) {
  res.json(await gpsService.deleteAnimal(req.params.animalId));
}

async function deleteDevice(req, res) {
  res.json(await gpsService.deleteDevice(req.params.deviceId));
}

async function getHistory(req, res) {
  res.json(await gpsService.getHistory(req.params.deviceId, req.query));
}

async function getStatistics(req, res) {
  res.json(await gpsService.getStatistics(req.query));
}

function listGeofences(req, res) {
  res.json(gpsService.listGeofences());
}

async function upsertGeofence(req, res) {
  res.json(await gpsService.upsertGeofence(req.params.geofenceId, req.body));
}

async function deleteGeofence(req, res) {
  res.json(await gpsService.deleteGeofence(req.params.geofenceId));
}

module.exports = {
  assignAnimal,
  deleteAnimal,
  deleteDevice,
  deleteGeofence,
  getHistory,
  getStatistics,
  listAnimals,
  listDevices,
  listGeofences,
  receiveTelemetry,
  updateAnimal,
  upsertGeofence,
};
