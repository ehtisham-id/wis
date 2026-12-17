const locationService = require('../services/locationService');

async function getLatest(req, res) {
  res.json({ location: await locationService.findLatest() });
}

async function getTrackedAnimals(req, res) {
  res.json(await locationService.findTrackedAnimals());
}

async function create(req, res) {
  const deviceId = req.params.deviceId
    || req.body.deviceId
    || req.query.deviceId
    || req.get('x-device-id')
    || (req.body.deviceId === undefined ? req.body.id : undefined);
  const body = deviceId && !req.body.deviceId ? { ...req.body, deviceId } : req.body;
  res.status(200).json({
    accepted: true,
    location: await locationService.save(body),
  });
}

async function createForDevice(req, res) {
  res.status(200).json({
    accepted: true,
    location: await locationService.save({ ...req.body, deviceId: req.params.deviceId }),
  });
}

module.exports = { create, createForDevice, getLatest, getTrackedAnimals };
