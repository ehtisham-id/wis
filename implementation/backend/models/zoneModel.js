const zones = require('../data/store').zones;
const documentDb = require('../data/documentDb');

function findAll() {
  return zones;
}

function findById(id) {
  return zones.find((zone) => zone.id === id) || null;
}

async function create(attributes) {
  const zone = { ...attributes, id: `zone${zones.length + 1}` };
  await documentDb.insertRecord('zones', zone);
  zones.push(zone);
  return zone;
}

module.exports = { create, findAll, findById };
