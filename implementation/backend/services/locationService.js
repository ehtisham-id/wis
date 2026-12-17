const ApiError = require('../exceptions/ApiError');
const mobileLocationModel = require('../models/mobileLocationModel');
const animalModel = require('../models/animalModel');
const mobileTrackers = require('../data/mobileTrackers');
const { requiredNumber } = require('./validationService');
const trackedDeviceIds = new Set(mobileTrackers.map((tracker) => tracker.deviceId));

function parseTimestamp(value) {
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (typeof value !== 'string' || !isoTimestamp.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ApiError(400, 'timestamp must be an ISO 8601 date-time with a timezone', 'timestamp');
  }
  return value;
}

async function save(body) {
  const deviceId = body.deviceId;
  if (typeof deviceId !== 'string' || !trackedDeviceIds.has(deviceId)) {
    throw new ApiError(400, `deviceId must be one of: ${[...trackedDeviceIds].join(', ')}`, 'deviceId');
  }
  const latitude = requiredNumber(body, 'latitude', -90, 90);
  const longitude = requiredNumber(body, 'longitude', -180, 180);
  const accuracy = body.accuracy === undefined
    ? null
    : requiredNumber(body, 'accuracy', 0, 100_000);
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
  await animalModel.update(tracker.animalId, {
    lat: latitude,
    lng: longitude,
    speed,
    behavior: speed > 0.3 ? 'WALKING' : 'RESTING',
    gpsFix: true,
    gpsLastSeen: location.receivedAt,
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
