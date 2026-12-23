const deviceService = require('../services/deviceService');

function list(req, res) {
  res.json(deviceService.list());
}

async function create(req, res) {
  res.status(201).json(await deviceService.create(req.body));
}

module.exports = { create, list };
