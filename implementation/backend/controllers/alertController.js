const incidentService = require('../services/incidentService');

function list(req, res) {
  res.json(incidentService.list(req.query));
}

async function create(req, res) {
  res.status(201).json(await incidentService.create(req.body));
}

async function resolve(req, res) {
  res.json(await incidentService.resolve(req.params.id));
}

module.exports = { create, list, resolve };
