const simulationRuntime = require('../services/simulationRuntime');
const ApiError = require('../exceptions/ApiError');

function getStatus(req, res) {
  res.json(simulationRuntime.getStatus());
}

async function updateStatus(req, res) {
  if (typeof req.body.running !== 'boolean') {
    throw new ApiError(400, 'running must be a boolean', 'running');
  }
  res.json(await simulationRuntime.setRunning(req.body.running));
}

module.exports = { getStatus, updateStatus };
