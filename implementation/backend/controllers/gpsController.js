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

module.exports = {
  assignAnimal,
  deleteAnimal,
  deleteDevice,
  getHistory,
  listAnimals,
  listDevices,
  receiveTelemetry,
  updateAnimal,
};
