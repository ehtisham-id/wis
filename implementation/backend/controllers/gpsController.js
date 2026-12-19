const gpsService = require('../services/gpsService');

async function receiveTelemetry(req, res) {
  res.status(200).json({ accepted: true, device: await gpsService.saveTelemetry(req.body) });
}

function listDevices(req, res) {
  res.json(gpsService.listDevices());
}

async function assignAnimal(req, res) {
  res.json(await gpsService.assignAnimal(req.params.deviceId, req.body));
}

async function getHistory(req, res) {
  res.json(await gpsService.getHistory(req.params.deviceId, req.query));
}

module.exports = { assignAnimal, getHistory, listDevices, receiveTelemetry };
