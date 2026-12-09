const ApiError = require('../exceptions/ApiError');
const userModel = require('../models/userModel');
const { assertOneOf, requiredString } = require('./validationService');

const roles = ['Admin', 'Data Entry Operator', 'Researcher', 'Government Official', 'Developer'];

function list() {
  const items = userModel.findAll();
  return { items, total: items.length };
}

async function create(body) {
  const name = requiredString(body, 'name');
  const email = requiredString(body, 'email');
  const role = assertOneOf(body.role, roles, 'role');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'email must be a valid email address', 'email');
  }
  if (userModel.findByEmail(email)) throw new ApiError(409, 'Email is already registered', 'email');
  return userModel.create({ name, email, role, status: 'Active', lastLogin: 'never' });
}

module.exports = { create, list };
