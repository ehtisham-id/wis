const ApiError = require('../exceptions/ApiError');
const gpsDeviceModel = require('../models/gpsDeviceModel');
const animalModel = require('../models/animalModel');
const geofenceModel = require('../models/geofenceModel');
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

const statisticsNumberFields = {
  speedThresholdKmh: { defaultValue: 0.5, minimum: 0, maximum: 300 },
  minStopMinutes: { defaultValue: 5, minimum: 0, maximum: 10_080 },
  accuracyMaxM: { defaultValue: 100, minimum: 0, maximum: 1_000_000 },
  maxSpeedKmh: { defaultValue: 150, minimum: 1, maximum: 1000 },
  maxGapMinutes: { defaultValue: 60, minimum: 0.1, maximum: 525_600 },
  gridSizeKm: { defaultValue: 1, minimum: 0.001, maximum: 1000 },
  kdeBandwidthKm: { defaultValue: null, minimum: 0.001, maximum: 1000 },
  kdeGridSize: { defaultValue: 48, minimum: 10, maximum: 120, integer: true },
  clusterEpsKm: { defaultValue: 0.5, minimum: 0.001, maximum: 1000 },
  clusterMinPoints: { defaultValue: 3, minimum: 2, maximum: 1000, integer: true },
  visitGapMinutes: { defaultValue: 30, minimum: 0.1, maximum: 525_600 },
};

function queryNumber(query, field, rule) {
  if (query[field] === undefined || query[field] === '') return rule.defaultValue;
  const value = Number(query[field]);
  if (!Number.isFinite(value) || value < rule.minimum || value > rule.maximum ||
      (rule.integer && !Number.isInteger(value))) {
    throw new ApiError(400, `${field} must be a ${rule.integer ? 'whole ' : ''}number from ${rule.minimum} to ${rule.maximum}`, field);
  }
  return value;
}

function queryIdentifier(query, field) {
  if (query[field] === undefined || query[field] === '') return null;
  const value = query[field];
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value)) {
    throw new ApiError(400, `${field} contains unsupported characters`, field);
  }
  return value;
}

function parseRangeDate(value, field, endOfDay = false) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string') {
    throw new ApiError(400, `${field} must be an ISO 8601 date or date-time`, field);
  }
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  if (!dateOnly && !isoTimestamp) {
    throw new ApiError(400, `${field} must be an ISO 8601 date or date-time`, field);
  }
  const parsed = new Date(dateOnly
    ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`
    : value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, `${field} must be a valid date`, field);
  }
  return parsed.toISOString();
}

function parseCoordinate(value, field) {
  const number = Number(value);
  if (value === null || value === '' || typeof value === 'boolean' || !Number.isFinite(number)) {
    throw new ApiError(400, `${field} must be a number`, field);
  }
  return number;
}

function validateGeofence(geofence) {
  if (!geofence || typeof geofence !== 'object' || Array.isArray(geofence)) {
    throw new ApiError(400, 'Geofence body must be a JSON object');
  }
  assertOnlyFields(geofence, ['geofenceId', 'name', 'type', 'center', 'radiusKm', 'vertices']);
  const name = requiredString(geofence, 'name', 120);
  const type = requiredString(geofence, 'type', 20).toLowerCase();
  if (!['circle', 'polygon'].includes(type)) {
    throw new ApiError(400, 'type must be circle or polygon', 'type');
  }
  const result = { name, type };
  if (type === 'circle') {
    if (!geofence.center || typeof geofence.center !== 'object' || Array.isArray(geofence.center)) {
      throw new ApiError(400, 'center must contain latitude and longitude', 'center');
    }
    assertOnlyFields(geofence.center, ['latitude', 'longitude']);
    const latitude = parseCoordinate(geofence.center.latitude, 'center.latitude');
    const longitude = parseCoordinate(geofence.center.longitude, 'center.longitude');
    if (latitude < -90 || latitude > 90) throw new ApiError(400, 'center.latitude must be from -90 to 90', 'center.latitude');
    if (longitude < -180 || longitude > 180) throw new ApiError(400, 'center.longitude must be from -180 to 180', 'center.longitude');
    const radiusKm = requiredNumber(geofence, 'radiusKm', 0.001, 5000);
    result.center = { latitude, longitude };
    result.radiusKm = radiusKm;
  } else {
    if (!Array.isArray(geofence.vertices) || geofence.vertices.length < 3 || geofence.vertices.length > 2000) {
      throw new ApiError(400, 'vertices must contain between 3 and 2000 points', 'vertices');
    }
    result.vertices = geofence.vertices.map((vertex, index) => {
      if (!vertex || typeof vertex !== 'object' || Array.isArray(vertex)) {
        throw new ApiError(400, `vertices[${index}] must contain latitude and longitude`, 'vertices');
      }
      assertOnlyFields(vertex, ['latitude', 'longitude']);
      const latitude = parseCoordinate(vertex.latitude, `vertices[${index}].latitude`);
      const longitude = parseCoordinate(vertex.longitude, `vertices[${index}].longitude`);
      if (latitude < -90 || latitude > 90) throw new ApiError(400, `vertices[${index}].latitude must be from -90 to 90`, 'vertices');
      if (longitude < -180 || longitude > 180) throw new ApiError(400, `vertices[${index}].longitude must be from -180 to 180`, 'vertices');
      return { latitude, longitude };
    });
  }
  return result;
}

function listGeofences() {
  const items = geofenceModel.findAll();
  return { items, total: items.length };
}

async function upsertGeofence(geofenceId, body) {
  if (typeof geofenceId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(geofenceId)) {
    throw new ApiError(400, 'geofenceId contains unsupported characters', 'geofenceId');
  }
  if (body.geofenceId !== undefined && body.geofenceId !== geofenceId) {
    throw new ApiError(400, 'geofenceId cannot be changed through this endpoint', 'geofenceId');
  }
  const validated = validateGeofence(body);
  const existing = geofenceModel.findById(geofenceId);
  const saved = await geofenceModel.upsert({
    geofenceId,
    ...validated,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  logEvent('info', 'gps.geofence.saved', { geofenceId, type: saved.type });
  return saved;
}

async function deleteGeofence(geofenceId) {
  const deleted = await geofenceModel.remove(geofenceId);
  if (!deleted) throw new ApiError(404, 'Geofence not found', 'geofenceId');
  logEvent('info', 'gps.geofence.deleted', { geofenceId });
  return { deleted: true, geofenceId };
}

async function getStatistics(query = {}) {
  const animalId = queryIdentifier(query, 'animalId');
  const deviceId = queryIdentifier(query, 'deviceId');
  const geofenceId = queryIdentifier(query, 'geofenceId');
  const from = parseRangeDate(query.from, 'from');
  const to = parseRangeDate(query.to, 'to', true);
  if (from && to && from > to) {
    throw new ApiError(400, 'from must be earlier than or equal to to', 'from');
  }
  const options = {};
  Object.entries(statisticsNumberFields).forEach(([field, rule]) => {
    options[field] = queryNumber(query, field, rule);
  });

  const devices = gpsDeviceModel.findAll();
  const deviceMap = new Map(devices.map((device) => [device.deviceId, device]));
  let resolvedDeviceIds = null;
  if (animalId) {
    const knownAnimal = animalModel.findById(animalId) ||
      devices.some((device) => device.animalId === animalId);
    if (!knownAnimal) throw new ApiError(404, 'Animal not found', 'animalId');
    resolvedDeviceIds = devices
      .filter((device) => device.animalId === animalId)
      .map((device) => device.deviceId);
  }
  if (deviceId) {
    if (!deviceMap.has(deviceId)) throw new ApiError(404, 'GPS device not found', 'deviceId');
    resolvedDeviceIds = resolvedDeviceIds
      ? resolvedDeviceIds.filter((id) => id === deviceId)
      : [deviceId];
  }
  let selectedGeofences = geofenceModel.findAll();
  if (geofenceId) {
    const geofence = geofenceModel.findById(geofenceId);
    if (!geofence) throw new ApiError(404, 'Geofence not found', 'geofenceId');
    selectedGeofences = [geofence];
  }
  const points = await gpsDeviceModel.findHistoryRange({
    deviceIds: resolvedDeviceIds === null ? undefined : resolvedDeviceIds,
    from: from || undefined,
    to: to || undefined,
  });
  const annotatedPoints = points.map((point) => ({
    ...point,
    animalId: point.animalId || deviceMap.get(point.deviceId)?.animalId || null,
  }));
  const analysis = gpsStatisticsService.analyze(annotatedPoints, {
    options,
    geofences: selectedGeofences,
  });
  return {
    filters: {
      animalId,
      deviceId,
      geofenceId,
      from,
      to,
      resolvedDeviceIds,
    },
    ...analysis,
  };
}

module.exports = {
  assignAnimal,
  deleteAnimal,
  deleteDevice,
  deleteGeofence,
  getHistory,
  getStatistics,
  listAnimals,
  listDevices,
  listGeofences,
  saveTelemetry,
  updateAnimal,
  upsertGeofence,
};
