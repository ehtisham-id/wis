const { MongoClient } = require('mongodb');

let client = null;
let database = null;

function getDatabase() {
  return database;
}

async function connectAndInitializeGps() {
  const connectionString = process.env.AZURE_DOCUMENT_DB;
  if (!connectionString) {
    const error = new Error('AZURE_DOCUMENT_DB must contain the Azure DocumentDB MongoDB connection string.');
    error.configKey = 'AZURE_DOCUMENT_DB';
    throw error;
  }

  client = new MongoClient(connectionString, {
    retryWrites: false,
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    await client.connect();
    database = client.db(process.env.AZURE_DOCUMENT_DB_NAME || 'wis');

    await database.collection('gps_devices').createIndex({ deviceId: 1 }, { unique: true });
    await database.collection('gps_locations').createIndex({ deviceId: 1, lastSeen: -1 });
    const gpsDevices = await database.collection('gps_devices').find({}).toArray();
    const gpsDeviceModel = require('../models/gpsDeviceModel');
    await gpsDeviceModel.loadFromDatabase(
      gpsDevices.map(({ _id, ...device }) => device),
      [],
    );
  } catch (error) {
    database = null;
    await client.close();
    client = null;
    const initializationError = new Error('Azure DocumentDB GPS initialization failed.', { cause: error });
    initializationError.configKey = 'AZURE_DOCUMENT_DB';
    throw initializationError;
  }
}

async function upsertGpsTelemetry(deviceId, telemetry) {
  if (!database) return { deviceId, ...telemetry };
  const collection = database.collection('gps_devices');
  const { deviceId: telemetryDeviceId, ...telemetryFields } = telemetry;
  await collection.updateOne(
    { deviceId },
    { $set: telemetryFields, $setOnInsert: { deviceId: telemetryDeviceId } },
    { upsert: true },
  );
  const device = await collection.findOne({ deviceId });
  if (!device) throw new Error(`The GPS device ${deviceId} could not be read after telemetry upsert.`);
  const { _id, ...fields } = device;
  return fields;
}

async function updateGpsAssignment(deviceId, assignment) {
  if (!database) return null;
  const collection = database.collection('gps_devices');
  const result = await collection.updateOne({ deviceId }, { $set: assignment });
  if (result.matchedCount !== 1) return null;
  const device = await collection.findOne({ deviceId });
  if (!device) throw new Error(`The GPS device ${deviceId} could not be read after assignment.`);
  const { _id, ...fields } = device;
  return fields;
}

async function markGpsDevicesOffline(deviceIds, lastSeenBefore) {
  if (!database || !deviceIds.length) return;
  await database.collection('gps_devices').updateMany(
    {
      deviceId: { $in: deviceIds },
      status: { $ne: 'offline' },
      $or: [
        { lastReceivedAt: { $lte: lastSeenBefore } },
        { lastReceivedAt: { $exists: false }, lastSeen: { $lte: lastSeenBefore } },
      ],
    },
    { $set: { status: 'offline' } },
  );
}

async function findInitialAdmin() {
  if (!database) return null;
  const collection = database.collection('admin_users');
  await collection.createIndex({ email: 1 }, { unique: true });
  const count = await collection.countDocuments({});
  if (count > 1) throw new Error('The admin_users collection must contain only one admin account.');
  const admin = await collection.findOne({ _id: 'admin' });
  if (count === 1 && !admin) throw new Error('The admin_users collection contains an unexpected account record.');
  return admin;
}

async function createInitialAdmin(admin) {
  if (!database) return null;
  const collection = database.collection('admin_users');
  try {
    await collection.insertOne({ _id: 'admin', ...admin });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await collection.findOne({ _id: 'admin' });
    if (existing) return existing;
    throw error;
  }
  return collection.findOne({ _id: 'admin' });
}

async function findAdminByEmail(email) {
  if (!database) return null;
  return database.collection('admin_users').findOne({ _id: 'admin', email });
}

async function appendGpsLocation(location) {
  if (!database) return;
  await database.collection('gps_locations').insertOne(location);
}

async function findGpsHistory(deviceId, limit) {
  if (!database) return null;
  const points = await database.collection('gps_locations')
    .find({ deviceId })
    .sort({ lastSeen: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return points.reverse().map(({ _id, ...point }) => point);
}

async function close() {
  const connectedClient = client;
  client = null;
  database = null;
  if (connectedClient) await connectedClient.close();
}

module.exports = {
  appendGpsLocation,
  close,
  connectAndInitializeGps,
  createInitialAdmin,
  findAdminByEmail,
  findInitialAdmin,
  findGpsHistory,
  getDatabase,
  markGpsDevicesOffline,
  updateGpsAssignment,
  upsertGpsTelemetry,
};
