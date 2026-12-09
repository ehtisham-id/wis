const userService = require('../services/userService');

function list(req, res) {
  res.json(userService.list());
}

async function create(req, res) {
  res.status(201).json(await userService.create(req.body));
}

module.exports = { create, list };
