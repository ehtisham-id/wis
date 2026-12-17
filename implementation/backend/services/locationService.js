const ApiError = require('../exceptions/ApiError');
const mobileLocationModel = require('../models/mobileLocationModel');
const animalModel = require('../models/animalModel');
const mobileTrackers = require('../data/mobileTrackers');
const trackedDeviceIds = new Set(mobileTrackers.map((tracker) => tracker.deviceId));
const deviceIdsByLowercase = new Map(
  [...trackedDeviceIds].map((deviceId) => [deviceId.toLowerCase(), deviceId]),
);

function resolveDeviceId(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return deviceIdsByLowercase.get(trimmed.toLowerCase()) || trimmed;
}

function readNumber(body, field, alias, minimum, maximum, optional = false) {
  let value = body[field] === undefined ? body[alias] : body[field];
  if (value === undefined || value === null) {
    if (optional) return null;
    throw new ApiError(400, `${field} must be a number from ${minimum} to ${maximum}`, field);
  }
  if (typeof value === 'string' && value.trim() !== '') value = Number(value);
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new ApiError(400, `${field} must be a number from ${minimum} to ${maximum}`, field);
  }
  return value;
}

function parseTimestamp(value) {
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  const withoutTimezone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/i;
  if (typeof value !== 'string') {
    throw new ApiError(400, 'timestamp must be an ISO 8601 date-time', 'timestamp');
  }
  const normalized = withoutTimezone.test(value) ? `${value}Z` : value;
  if (!isoTimestamp.test(normalized) || Number.isNaN(Date.parse(normalized))) {
    throw new ApiError(400, 'timestamp must be an ISO 8601 date-time', 'timestamp');
  }
  return normalized;
}

async function save(body) {
  const deviceId = resolveDeviceId(body.deviceId);
  if (typeof deviceId !== 'string' || !deviceId.trim()) {
    throw new ApiError(400, 'deviceId is required. POST the fix to /api/location/:deviceId or include deviceId/id in the body, query, or X-Device-ID header.', 'deviceId');
  }
  if (!trackedDeviceIds.has(deviceId)) {
    throw new ApiError(400, `deviceId must be one of: ${[...trackedDeviceIds].join(', ')}. POST the fix to /api/location/<deviceId> or include deviceId/id in the body, query, or X-Device-ID header.`, 'deviceId');
  }
  const latitude = readNumber(body, 'latitude', 'lat', -90, 90);
  const longitude = readNumber(body, 'longitude', 'lng', -180, 180);
  const accuracy = readNumber(body, 'accuracy', 'accuracy', 0, 100_000, true);
  const timestamp = body.timestamp === undefined
    ? new Date().toISOString()
    : parseTimestamp(body.timestamp);

  const previous = await mobileLocationModel.findByDeviceId(deviceId);
  let speed = 0;
  if (previous) {
    const elapsedSeconds = (Date.parse(timestamp) - Date.parse(previous.timestamp)) / 1000;
    if (elapsedSeconds > 0) {
      const radians = (degrees) => degrees * Math.PI / 180;
      const latitudeDelta = radians(latitude - previous.latitude);
      const longitudeDelta = radians(longitude - previous.longitude);
      const latitude1 = radians(previous.latitude);
      const latitude2 = radians(latitude);
      const haversine = Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
      const distance = 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
      speed = Number((distance / elapsedSeconds).toFixed(2));
    }
  }

  const location = await mobileLocationModel.save({
    deviceId,
    latitude,
    longitude,
    accuracy,
    timestamp,
    speed,
  });
  const tracker = mobileTrackers.find((item) => item.deviceId === deviceId);
  const behavior = speed > 0.3 ? 'WALKING' : 'RESTING';
  await animalModel.update(tracker.animalId, {
    lat: latitude,
    lng: longitude,
    speed,
    behavior,
    gpsFix: true,
    gpsLastSeen: location.receivedAt,
  });
  await animalModel.appendMovement(tracker.animalId, {
    lat: latitude,
    lng: longitude,
    time: timestamp,
    speed,
    activity: behavior,
  });
  return location;
}

async function findLatest() {
  return mobileLocationModel.findLatest();
}

async function findTrackedAnimals() {
  const items = await Promise.all(mobileTrackers.map(async (tracker) => ({
    ...tracker,
    location: await mobileLocationModel.findByDeviceId(tracker.deviceId),
  })));
  return {
    items,
  };
}

function getTrackerProfiles() {
  return mobileTrackers.map((tracker) => ({ ...tracker, location: null }));
}

module.exports = { findLatest, findTrackedAnimals, getTrackerProfiles, save };
