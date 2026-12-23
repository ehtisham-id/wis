const tasks = require('../data/store').tasks;
const documentDb = require('../data/documentDb');

function findAll() {
  return tasks;
}

function findById(id) {
  return tasks.find((task) => String(task.id) === String(id)) || null;
}

async function create(attributes) {
  const id = tasks.reduce((max, task) => Math.max(max, Number(task.id) || 0), 0) + 1;
  const task = { ...attributes, id };
  await documentDb.insertRecord('tasks', task);
  tasks.push(task);
  return task;
}

async function update(id, changes) {
  const task = findById(id);
  if (!task) return null;
  await documentDb.updateRecord('tasks', task.id, changes);
  Object.assign(task, changes);
  return task;
}

module.exports = { create, findAll, findById, update };
