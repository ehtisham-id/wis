const ApiError = require('../exceptions/ApiError');
const mobileLocationModel = require('../models/mobileLocationModel');
const mobileTrackers = require('../data/mobileTrackers');
const { requiredNumber } = require('./validationService');
const trackedDeviceIds = new Set(mobileTrackers.map((tracker) => tracker.deviceId));
const legacyTracker = {
  deviceId: 'MOBILE-GPS',
  name: 'Phone GPS',
  species: 'Unassigned phone',
  icon: 'fa-location-dot',
  color: '#0284c7',
};

function parseTimestamp(value) {
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (typeof value !== 'string' || !isoTimestamp.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ApiError(400, 'timestamp must be an ISO 8601 date-time with a timezone', 'timestamp');
  }
  return value;
}

async function save(body) {
  const deviceId = body.deviceId === undefined ? undefined : body.deviceId;
  if (deviceId !== undefined && (typeof deviceId !== 'string' || !trackedDeviceIds.has(deviceId))) {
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

  return mobileLocationModel.save({ deviceId, latitude, longitude, accuracy, timestamp });
}

async function findLatest() {
  return mobileLocationModel.findLatest();
}

async function findTrackedAnimals() {
  const items = await Promise.all(mobileTrackers.map(async (tracker) => ({
      ...tracker,
      location: await mobileLocationModel.findByDeviceId(tracker.deviceId),
  })));
  const legacyLocation = await mobileLocationModel.findByDeviceId(legacyTracker.deviceId);
  if (legacyLocation) items.push({ ...legacyTracker, location: legacyLocation });
  return {
    items,
  };
}

function getTrackerProfiles() {
  return mobileTrackers.map((tracker) => ({ ...tracker, location: null }));
}

module.exports = { findLatest, findTrackedAnimals, getTrackerProfiles, save };
