const ApiError = require('../exceptions/ApiError');
const animalModel = require('../models/animalModel');
const incidentModel = require('../models/incidentModel');
const zoneModel = require('../models/zoneModel');
const { assertOneOf, requiredString } = require('./validationService');

function list(query) {
  if (query.status) assertOneOf(query.status, ['Open', 'Resolved'], 'status');
  const items = incidentModel.findAll().filter((incident) =>
    !query.status || incident.status === query.status);
  return { items, total: items.length };
}

async function create(body) {
  const type = requiredString(body, 'type');
  const description = requiredString(body, 'description');
  const zoneId = requiredString(body, 'zoneId');
  const zone = zoneModel.findById(zoneId);
  if (!zone) throw new ApiError(400, 'zoneId does not match an existing zone', 'zoneId');
  const animal = body.animal === undefined || body.animal === null || body.animal === ''
    ? null
    : body.animal;
  if (animal !== null && (typeof animal !== 'string' || !animalModel.findById(animal))) {
    throw new ApiError(400, 'animal must be null or an existing animal ID', 'animal');
  }
  return incidentModel.create({
    type,
    animal,
    zone: zone.name,
    time: new Date().toISOString(),
    status: 'Open',
    description,
  });
}

async function resolve(id) {
  const incident = await incidentModel.update(id, {
    status: 'Resolved',
    time: new Date().toISOString(),
  });
  if (!incident) throw new ApiError(404, 'Incident not found');
  return incident;
}

module.exports = { create, list, resolve };
