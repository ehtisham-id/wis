const incidents = require('../data/store').incidents;
const documentDb = require('../data/documentDb');

function findAll() {
  return incidents;
}

async function create(attributes) {
  const nextNumber = incidents.reduce((max, incident) => {
    const match = /^INC-(\d+)$/.exec(incident.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0) + 1;
  const incident = { ...attributes, id: `INC-${String(nextNumber).padStart(3, '0')}` };
  await documentDb.insertRecord('incidents', incident);
  incidents.unshift(incident);
  return incident;
}

function findById(id) {
  return incidents.find((incident) => incident.id === id) || null;
}

async function update(id, changes) {
  const incident = findById(id);
  if (!incident) return null;
  await documentDb.updateRecord('incidents', id, changes);
  Object.assign(incident, changes);
  return incident;
}

module.exports = { create, findAll, findById, update };
