const ApiError = require('../exceptions/ApiError');
const zoneModel = require('../models/zoneModel');
const { requiredNumber, requiredString } = require('./validationService');

function list() {
  return { items: zoneModel.findAll() };
}

async function create(body) {
  const name = requiredString(body, 'name');
  const color = requiredString(body, 'color');
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    throw new ApiError(400, 'color must be a six-digit hex color', 'color');
  }
  const center = body.center;
  if (!center || typeof center !== 'object' || Array.isArray(center)) {
    throw new ApiError(400, 'center must contain lat and lng numbers', 'center');
  }
  const lat = requiredNumber(center, 'lat', -90, 90);
  const lng = requiredNumber(center, 'lng', -180, 180);
  const bounds = body.bounds;
  if (!Array.isArray(bounds) || bounds.length < 2 || bounds.some((point) =>
    !Array.isArray(point) || point.length !== 2 ||
    point.some((coordinate) => typeof coordinate !== 'number' || !Number.isFinite(coordinate)))) {
    throw new ApiError(400, 'bounds must be an array of [lat, lng] coordinate pairs', 'bounds');
  }
  return zoneModel.create({ name, color, center: { lat, lng }, bounds });
}

module.exports = { create, list };
