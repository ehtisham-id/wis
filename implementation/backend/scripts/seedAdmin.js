#!/usr/bin/env node

require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });

const documentDb = require('../data/documentDb');
const authService = require('../services/authService');
const adminModel = require('../models/adminModel');

async function main() {
  await documentDb.connectAndInitializeGps();
  const reset = process.argv.includes('--reset');
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const existing = await adminModel.findInitialAdmin();
  if (existing && !reset) {
    console.log(`Admin account already exists for ${existing.email}. Run "npm run seed:admin -- --reset" to replace its credentials.`);
    return;
  }
  if (existing) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('ADMIN_EMAIL must be a valid email address.');
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 256) {
      throw new Error('ADMIN_PASSWORD must be between 12 and 256 characters.');
    }
    await adminModel.saveInitialAdmin({
      email,
      passwordHash: await authService.hashPassword(password),
      createdAt: existing.createdAt || new Date().toISOString(),
    });
    console.log(`Admin credentials reset for ${email}.`);
    return;
  }
  await authService.initialize();
  const seeded = await adminModel.findInitialAdmin();
  console.log(`Admin account seeded for ${seeded.email}.`);
}

main()
  .catch((error) => {
    console.error('Admin seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await documentDb.close().catch(() => {});
  });
