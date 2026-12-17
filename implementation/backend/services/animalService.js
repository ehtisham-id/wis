const ApiError = require('../exceptions/ApiError');
const animalModel = require('../models/animalModel');
const zoneModel = require('../models/zoneModel');
const { assertOneOf, getDateRange, requiredNumber, requiredString } = require('./validationService');

const healthValues = ['HEALTHY', 'WARNING', 'CRITICAL'];
const genders = ['Female', 'Male', 'Unknown'];

function list(query) {
  const { species, health, zoneId, search } = query;
  if (health) assertOneOf(health, healthValues, 'health');
  const filtered = animalModel.findAll().filter((animal) => {
    const term = String(search || '').trim().toLowerCase();
    return (!species || animal.species.toLowerCase() === String(species).toLowerCase()) &&
      (!health || animal.health === health) &&
      (!zoneId || animal.zoneId === zoneId) &&
      (!term || [animal.id, animal.name, animal.species, animal.breed]
        .some((value) => value.toLowerCase().includes(term)));
  });
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, 'limit must be an integer from 1 to 100', 'limit');
  }

  let offset = 0;
  if (query.cursor) {
    const decoded = Buffer.from(String(query.cursor), 'base64url').toString('utf8');
    if (!/^\d+$/.test(decoded) || !Number.isSafeInteger(Number(decoded))) {
      throw new ApiError(400, 'cursor is invalid', 'cursor');
    }
    offset = Number(decoded);
  }
  const items = filtered.slice(offset, offset + limit);
  const nextOffset = offset + items.length;
  return {
    items,
    total: filtered.length,
    nextCursor: nextOffset < filtered.length
      ? Buffer.from(String(nextOffset)).toString('base64url')
      : null,
  };
}

function getById(id) {
  const animal = animalModel.findById(id);
  if (!animal) throw new ApiError(404, 'Animal not found');
  return animal;
}

function getHistory(id, query) {
  getById(id);
  const { from, to } = getDateRange(query);
  const limit = query.limit === undefined ? 100 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new ApiError(400, 'limit must be an integer from 1 to 500', 'limit');
  }
  const points = animalModel.findHistory(id)
    .filter((point) => {
      const date = new Date(point.time);
      return (!from || date >= from) && (!to || date <= to);
    })
    .slice(-limit);
  const distanceKm = points.slice(1).reduce((distance, point, index) => {
    const previous = points[index];
    const latKm = (point.lat - previous.lat) * 111;
    const lngKm = (point.lng - previous.lng) * 111 * Math.cos(point.lat * Math.PI / 180);
    return distance + Math.hypot(latKm, lngKm);
  }, 0);
  const durationMin = points.length > 1
    ? (new Date(points[points.length - 1].time) - new Date(points[0].time)) / 60_000
    : 0;
  return {
    animalId: id,
    points,
    summary: {
      distanceKm: Number(distanceKm.toFixed(2)),
      durationMin,
      avgSpeed: points.length
        ? Number((points.reduce((sum, point) => sum + point.speed, 0) / points.length).toFixed(2))
        : 0,
    },
  };
}

async function create(body) {
  const species = requiredString(body, 'species');
  const name = body.name === undefined ? species : requiredString(body, 'name');
  const breed = requiredString(body, 'breed');
  const gender = assertOneOf(body.gender, genders, 'gender');
  const age = requiredNumber(body, 'age');
  const weight = requiredNumber(body, 'weight');
  const zoneId = requiredString(body, 'zoneId');
  const zone = zoneModel.findById(zoneId);
  if (!zone) throw new ApiError(400, 'zoneId does not match an existing zone', 'zoneId');
  return animalModel.create({
    species, name, breed, gender, age, weight, zoneId,
    lat: zone.center.lat, lng: zone.center.lng,
  });
}

module.exports = { create, getById, getHistory, list };
