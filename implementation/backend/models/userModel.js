const users = require('../data/store').users;
const documentDb = require('../data/documentDb');

function findAll() {
  return users;
}

function findByEmail(email) {
  return users.find((user) => user.email.toLowerCase() === email.toLowerCase()) || null;
}

async function create(attributes) {
  const id = users.reduce((max, user) => Math.max(max, Number(user.id) || 0), 0) + 1;
  const user = { ...attributes, id };
  await documentDb.insertRecord('users', user);
  users.push(user);
  return user;
}

module.exports = { create, findAll, findByEmail };
