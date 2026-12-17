const ApiError = require('../exceptions/ApiError');
const mobileLocationModel = require('../models/mobileLocationModel');
const { requiredNumber } = require('./validationService');

function parseTimestamp(value) {
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (typeof value !== 'string' || !isoTimestamp.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ApiError(400, 'timestamp must be an ISO 8601 date-time with a timezone', 'timestamp');
  }
  return value;
}

async function save(body) {
  const latitude = requiredNumber(body, 'latitude', -90, 90);
  const longitude = requiredNumber(body, 'longitude', -180, 180);
  const accuracy = body.accuracy === undefined
    ? null
    : requiredNumber(body, 'accuracy', 0, 100_000);
  const timestamp = body.timestamp === undefined
    ? new Date().toISOString()
    : parseTimestamp(body.timestamp);

  return mobileLocationModel.save({ latitude, longitude, accuracy, timestamp });
}

async function findLatest() {
  return mobileLocationModel.findLatest();
}

module.exports = { findLatest, save };
