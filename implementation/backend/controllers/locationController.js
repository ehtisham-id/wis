const locationService = require('../services/locationService');

async function getLatest(req, res) {
  res.json({ location: await locationService.findLatest() });
}

async function getTrackedAnimals(req, res) {
  res.json(await locationService.findTrackedAnimals());
}

async function create(req, res) {
  res.status(200).json({
    accepted: true,
    location: await locationService.save(req.body),
  });
}

module.exports = { create, getLatest, getTrackedAnimals };
