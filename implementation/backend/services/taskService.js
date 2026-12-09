const ApiError = require('../exceptions/ApiError');
const taskModel = require('../models/taskModel');
const { assertOneOf, requiredString } = require('./validationService');

function list() {
  const items = taskModel.findAll();
  return { items, total: items.length };
}

async function create(body) {
  const title = requiredString(body, 'title');
  const zone = requiredString(body, 'zone');
  const priority = assertOneOf(body.priority, ['low', 'medium', 'high'], 'priority');
  const due = typeof body.due === 'string' ? body.due.trim() : '';
  return taskModel.create({
    title,
    zone,
    priority,
    meta: due ? `${zone} · Due ${due}` : zone,
    done: false,
  });
}

async function update(id, body) {
  if (typeof body.done !== 'boolean') throw new ApiError(400, 'done must be a boolean', 'done');
  const task = await taskModel.update(id, { done: body.done });
  if (!task) throw new ApiError(404, 'Task not found');
  return task;
}

module.exports = { create, list, update };
