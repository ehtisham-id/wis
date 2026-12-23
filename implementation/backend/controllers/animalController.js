const animalService = require('../services/animalService');

function list(req, res) {
  res.json(animalService.list(req.query));
}

function getById(req, res) {
  res.json(animalService.getById(req.params.id));
}

function getHistory(req, res) {
  res.json(animalService.getHistory(req.params.id, req.query));
}

async function create(req, res) {
  res.status(201).json(await animalService.create(req.body));
}

module.exports = { create, getById, getHistory, list };
