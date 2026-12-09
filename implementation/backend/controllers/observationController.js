const observationService = require('../services/observationService');

function list(req, res) {
  res.json(observationService.list(req.query));
}

module.exports = { list };
