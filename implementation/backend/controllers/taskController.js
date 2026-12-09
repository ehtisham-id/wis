const taskService = require('../services/taskService');

function list(req, res) {
  res.json(taskService.list());
}

async function create(req, res) {
  res.status(201).json(await taskService.create(req.body));
}

async function update(req, res) {
  res.json(await taskService.update(req.params.id, req.body));
}

module.exports = { create, list, update };
