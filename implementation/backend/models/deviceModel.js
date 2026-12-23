const devices = require('../data/store').devices;
const documentDb = require('../data/documentDb');

function findAll() {
  return devices;
}

function findById(id) {
  return devices.find((device) => device.id === id) || null;
}

async function create(attributes) {
  const device = { ...attributes };
  await documentDb.insertRecord('devices', device);
  devices.push(device);
  return device;
}

module.exports = { create, findAll, findById };
