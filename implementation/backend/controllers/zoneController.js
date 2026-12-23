const zoneService = require('../services/zoneService');

function list(req, res) {
  res.json(zoneService.list());
}

async function create(req, res) {
  res.status(201).json(await zoneService.create(req.body));
}

module.exports = { create, list };
