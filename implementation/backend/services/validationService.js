const ApiError = require('../exceptions/ApiError');

function requiredString(body, field) {
  if (typeof body[field] !== 'string' || !body[field].trim()) {
    throw new ApiError(400, `${field} is required and must be a non-empty string`, field);
  }
  return body[field].trim();
}

function requiredNumber(body, field, minimum = 0, maximum = Number.POSITIVE_INFINITY) {
  const value = body[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new ApiError(400, `${field} must be a number from ${minimum} to ${maximum}`, field);
  }
  return value;
}

function validateDate(value, field) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, `${field} must be a valid date`, field);
  return date;
}

function getDateRange(query) {
  const from = validateDate(query.from, 'from');
  const to = validateDate(query.to, 'to');
  if (from && to && from > to) {
    throw new ApiError(400, 'from must be earlier than or equal to to', 'from');
  }
  return { from, to };
}

function assertOneOf(value, allowed, field) {
  if (!allowed.includes(value)) {
    throw new ApiError(400, `${field} must be one of: ${allowed.join(', ')}`, field);
  }
  return value;
}

module.exports = { assertOneOf, getDateRange, requiredNumber, requiredString, validateDate };
