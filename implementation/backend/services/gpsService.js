const ApiError = require('../exceptions/ApiError');
const gpsDeviceModel = require('../models/gpsDeviceModel');
const animalModel = require('../models/animalModel');
const gpsStatisticsService = require('./gpsStatisticsService');
const { logEvent } = require('./eventLogger');
const { genders, species } = require('../constants/animalOptions');

const telemetryFields = [
  'deviceId', 'type', 'battery', 'signal', 'status', 'lastSeen', 'latitude',
  'longitude', 'accuracy', 'altitude', 'speed', 'heading', 'isSimulatedOffset', 'source',
];
const assignmentFields = ['animalId', 'animalName', 'species', 'breed', 'gender', 'age', 'weight', 'imageUrl'];

function requiredString(body, field, maximumLength = 120) {
  const value = body[field];
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximumLength) {
    throw new ApiError(400, `${field} must be a non-empty string no longer than ${maximumLength} characters`, field);
  }
  return value.trim();
}

function requiredNumber(body, field, minimum, maximum, integer = false) {
  const rawValue = body[field];
  const value = typeof rawValue === 'number' || (typeof rawValue === 'string' && rawValue.trim())
    ? Number(rawValue)
    : Number.NaN;
  if (!Number.isFinite(value) || value < minimum || value > maximum ||
      (integer && !Number.isInteger(value))) {
    throw new ApiError(400, `${field} must be a ${integer ? 'whole ' : ''}number from ${minimum} to ${maximum}`, field);
  }
  return value;
}

function optionalNumber(body, field, minimum, maximum) {
  if (body[field] === undefined || body[field] === null || body[field] === '') return null;
  return requiredNumber(body, field, minimum, maximum);
}

function normalizeHeading(value) {
  const heading = optionalNumber({ heading: value }, 'heading', -Number.MAX_VALUE, Number.MAX_VALUE);
  return heading === null ? null : ((heading % 360) + 360) % 360;
}

function assertOnlyFields(body, allowedFields) {
  const unknown = Object.keys(body).find((field) => !allowedFields.includes(field));
  if (unknown) throw new ApiError(400, `Unexpected field "${unknown}"`, unknown);
}

function parseIsoDate(value, field) {
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (typeof value !== 'string' || !isoTimestamp.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ApiError(400, `${field} must be an ISO 8601 date-time with a timezone`, field);
  }
  return new Date(value).toISOString();
}

function validateTelemetry(body) {
  assertOnlyFields(body, telemetryFields);
  const deviceId = requiredString(body, 'deviceId');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(deviceId)) {
    throw new ApiError(400, 'deviceId contains unsupported characters', 'deviceId');
  }
  const isSimulatedOffset = body.isSimulatedOffset ?? false;
  if (typeof isSimulatedOffset !== 'boolean') {
    throw new ApiError(400, 'isSimulatedOffset must be a boolean', 'isSimulatedOffset');
  }
  const status = requiredString(body, 'status', 30);
  if (!['online', 'offline'].includes(status.toLowerCase())) {
    throw new ApiError(400, 'status must be online or offline', 'status');
  }
  return {
    deviceId,
    type: requiredString(body, 'type', 80),
    battery: requiredNumber(body, 'battery', 0, 100),
    signal: requiredString(body, 'signal', 40),
    status: status.toLowerCase(),
    lastSeen: parseIsoDate(body.lastSeen, 'lastSeen'),
    latitude: requiredNumber(body, 'latitude', -90, 90),
    longitude: requiredNumber(body, 'longitude', -180, 180),
    accuracy: optionalNumber(body, 'accuracy', 0, 100_000),
    altitude: optionalNumber(body, 'altitude', -12_000, 100_000),
    speed: optionalNumber(body, 'speed', 0, 1_000),
    heading: normalizeHeading(body.heading),
    isSimulatedOffset,
    source: requiredString(body, 'source', 120),
  };
}

function validateAssignment(body) {
  assertOnlyFields(body, assignmentFields);
  const animalId = requiredString(body, 'animalId');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(animalId)) {
    throw new ApiError(400, 'animalId contains unsupported characters', 'animalId');
  }
  const animalName = requiredString(body, 'animalName');
  const speciesValue = requiredString(body, 'species', 80);
  if (!species.includes(speciesValue)) {
    throw new ApiError(400, 'species must be selected from the supported species list', 'species');
  }
  const assignment = { animalId, animalName, species: speciesValue };

  if (body.breed !== undefined) {
    assignment.breed = body.breed === null || body.breed === '' ? null : requiredString(body, 'breed');
  }
  if (body.gender !== undefined) {
    const gender = body.gender === null || body.gender === '' ? null : requiredString(body, 'gender', 30);
    if (gender !== null && !genders.includes(gender)) {
      throw new ApiError(400, 'gender must be Female, Male, or Unknown', 'gender');
    }
    assignment.gender = gender;
  }
  if (body.age !== undefined) {
    assignment.age = body.age === null ? null : requiredNumber(body, 'age', 0, 100, true);
  }
  if (body.weight !== undefined) {
    assignment.weight = body.weight === null ? null : requiredNumber(body, 'weight', 0, 100_000);
  }
  if (body.imageUrl !== undefined) {
    if (typeof body.imageUrl !== 'string' || body.imageUrl.length > 2_800_000) {
      throw new ApiError(400, 'imageUrl must be a URL or an image up to 2 MB', 'imageUrl');
    }
    const url = body.imageUrl.trim();
    const allowedUrl = /^https?:\/\/\S+$/i.test(url) || /^\/(?!\/)[\w./-]+$/.test(url);
    const allowedImage = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(url);
    if (url && !allowedUrl && !allowedImage) {
      throw new ApiError(400, 'imageUrl must be an HTTP(S) URL, a local path, or a PNG/JPEG/WebP image data URL', 'imageUrl');
    }
    assignment.imageUrl = url;
  }
  return assignment;
}

async function saveTelemetry(body) {
  const telemetry = validateTelemetry(body);
  const device = await gpsDeviceModel.saveTelemetry(telemetry.deviceId, telemetry);
  logEvent('info', 'gps.telemetry.accepted', {
    deviceId: telemetry.deviceId,
    status: telemetry.status,
    simulatedOffset: telemetry.isSimulatedOffset,
  });
  return gpsDeviceModel.toApiDevice(device);
}

async function assignAnimal(deviceId, body) {
  if (typeof deviceId !== 'string' || !deviceId.trim()) throw new ApiError(400, 'deviceId is required', 'deviceId');
  const assignment = validateAssignment(body);
  if (!gpsDeviceModel.findById(deviceId)) throw new ApiError(404, 'GPS device has not sent telemetry yet', 'deviceId');
  await animalModel.upsert(assignment);
  const device = await gpsDeviceModel.assignAnimal(deviceId, assignment);
  if (!device) throw new ApiError(404, 'GPS device has not sent telemetry yet', 'deviceId');
  logEvent('info', 'gps.animal.assignment.updated', {
    deviceId,
    animalId: assignment.animalId,
  });
  return gpsDeviceModel.toApiDevice(device);
}

function listAnimals() {
  const items = animalModel.findAll();
  return { items, total: items.length };
}

async function updateAnimal(animalId, body) {
  if (typeof animalId !== 'string' || !animalId.trim()) {
    throw new ApiError(400, 'animalId is required', 'animalId');
  }
  const assignment = validateAssignment(body);
  if (assignment.animalId !== animalId) {
    throw new ApiError(400, 'animalId cannot be changed through this endpoint', 'animalId');
  }
  const animal = await animalModel.update(animalId, assignment);
  if (!animal) throw new ApiError(404, 'Animal not found', 'animalId');
  return animal;
}

async function deleteAnimal(animalId) {
  const animal = await animalModel.remove(animalId);
  if (!animal) throw new ApiError(404, 'Animal not found', 'animalId');
  logEvent('info', 'gps.animal.deleted', { animalId });
  return { deleted: true, animalId };
}

async function deleteDevice(deviceId) {
  const device = await gpsDeviceModel.deleteDevice(deviceId);
  if (!device) throw new ApiError(404, 'GPS device not found', 'deviceId');
  logEvent('info', 'gps.device.deleted', { deviceId });
  return { deleted: true, deviceId };
}

function listDevices() {
  const items = gpsDeviceModel.findAll().map(gpsDeviceModel.toApiDevice);
  return { items, total: items.length };
}

async function getHistory(deviceId, query) {
  const device = gpsDeviceModel.findById(deviceId);
  if (!device) throw new ApiError(404, 'GPS device not found', 'deviceId');
  const requestedLimit = query.limit === undefined ? 500 : Number(query.limit);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 5000) {
    throw new ApiError(400, 'limit must be an integer from 1 to 5000', 'limit');
  }
  const points = await gpsDeviceModel.findHistory(deviceId, requestedLimit);
  return {
    deviceId,
    items: points,
    total: points.length,
    statistics: gpsStatisticsService.summarize(points),
  };
}

module.exports = {
  assignAnimal,
  deleteAnimal,
  deleteDevice,
  getHistory,
  listAnimals,
  listDevices,
  saveTelemetry,
  updateAnimal,
};
