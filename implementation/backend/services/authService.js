const { promisify } = require('node:util');
const {
  createHmac,
  randomBytes,
  scrypt: scryptCallback,
  timingSafeEqual,
} = require('node:crypto');
const ApiError = require('../exceptions/ApiError');
const adminModel = require('../models/adminModel');
const { logEvent } = require('./eventLogger');

const scrypt = promisify(scryptCallback);
const cookieName = 'wis_admin_session';
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const dummySalt = Buffer.alloc(16, 0x5a);
const dummyPasswordHash = Buffer.alloc(64);
let sessionSecret;

function configurationError(configKey, message) {
  const error = new Error(message);
  error.configKey = configKey;
  return error;
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateSessionSecret() {
  const configuredSecret = process.env.SESSION_SECRET;
  if (configuredSecret) {
    if (Buffer.byteLength(configuredSecret) < 32) {
      throw configurationError('SESSION_SECRET', 'SESSION_SECRET must contain at least 32 bytes.');
    }
    sessionSecret = configuredSecret;
    return;
  }
  if (process.env.NODE_ENV === 'production') {
    throw configurationError('SESSION_SECRET', 'SESSION_SECRET must be set in production.');
  }
  sessionSecret = randomBytes(32).toString('base64url');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`;
}

async function verifyPassword(password, encodedHash) {
  let salt = dummySalt;
  let expectedHash = dummyPasswordHash;
  let hasStoredHash = false;
  if (typeof encodedHash === 'string') {
    const [algorithm, encodedSalt, encodedKey] = encodedHash.split('$');
    if (algorithm === 'scrypt' && encodedSalt && encodedKey) {
      salt = Buffer.from(encodedSalt, 'base64url');
      expectedHash = Buffer.from(encodedKey, 'base64url');
      hasStoredHash = salt.length === 16 && expectedHash.length === 64;
    }
  }
  const actualHash = await scrypt(password, salt, 64);
  return hasStoredHash && timingSafeEqual(actualHash, expectedHash);
}

async function initialize(options = {}) {
  if (options.sessionSecret) {
    if (Buffer.byteLength(options.sessionSecret) < 32) {
      throw configurationError('SESSION_SECRET', 'SESSION_SECRET must contain at least 32 bytes.');
    }
    sessionSecret = options.sessionSecret;
  } else {
    validateSessionSecret();
  }
  const existingAdmin = await adminModel.findInitialAdmin();
  if (existingAdmin) return;

  const email = normalizeEmail(options.adminEmail ?? process.env.ADMIN_EMAIL);
  const password = options.adminPassword ?? process.env.ADMIN_PASSWORD;
  if (!validEmail(email)) {
    throw configurationError('ADMIN_EMAIL', 'Set a valid ADMIN_EMAIL before the first startup to create the initial admin.');
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) {
    throw configurationError('ADMIN_PASSWORD', 'Set ADMIN_PASSWORD to a password between 12 and 256 characters before the first startup.');
  }

  await adminModel.createInitialAdmin({
    email,
    passwordHash: await hashPassword(password),
    createdAt: new Date().toISOString(),
  });
  logEvent('info', 'auth.admin.initialized');
}

async function authenticate(emailInput, password) {
  const email = normalizeEmail(emailInput);
  if (!email || typeof password !== 'string' || password.length > 256) return null;
  const admin = await adminModel.findByEmail(email);
  const matches = await verifyPassword(password, admin?.passwordHash);
  return matches ? { email: admin.email } : null;
}

function signPayload(payload) {
  return createHmac('sha256', sessionSecret).update(payload).digest('base64url');
}

function createSessionToken(admin) {
  if (!sessionSecret) throw new Error('Authentication has not been initialized.');
  const payload = Buffer.from(JSON.stringify({
    email: admin.email,
    expiresAt: Date.now() + sessionLifetimeMs,
  })).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

function verifySession(token) {
  if (!sessionSecret || typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  const expectedSignature = Buffer.from(signPayload(payload));
  const suppliedSignature = Buffer.from(signature);
  if (suppliedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(suppliedSignature, expectedSignature)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof session.email !== 'string' || !Number.isFinite(session.expiresAt) ||
        session.expiresAt <= Date.now()) return null;
    return { email: session.email };
  } catch {
    return null;
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    maxAge: sessionLifetimeMs,
    path: '/',
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
  };
}

module.exports = {
  authenticate,
  cookieName,
  cookieOptions,
  createSessionToken,
  hashPassword,
  initialize,
  verifySession,
};
