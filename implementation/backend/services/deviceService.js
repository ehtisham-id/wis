const ApiError = require('../exceptions/ApiError');
const animalModel = require('../models/animalModel');
const deviceModel = require('../models/deviceModel');
const { requiredString } = require('./validationService');

function list() {
  const items = deviceModel.findAll();
  return { items, total: items.length };
}

async function create(body) {
  const id = requiredString(body, 'id');
  const type = requiredString(body, 'type');
  if (deviceModel.findById(id)) throw new ApiError(409, 'Device ID already exists', 'id');
  const animal = body.animal === undefined || body.animal === null || body.animal === ''
    ? null
    : body.animal;
  if (animal !== null && (typeof animal !== 'string' || !animalModel.findById(animal))) {
    throw new ApiError(400, 'animal must be null or an existing animal ID', 'animal');
  }
  return deviceModel.create({
    id,
    animal,
    type,
    battery: 100,
    signal: 'Good',
    status: 'Online',
    lastSeen: new Date().toISOString(),
  });
}

module.exports = { create, list };
