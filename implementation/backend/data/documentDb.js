const { MongoClient } = require('mongodb');

let client = null;
let database = null;

function getDatabase() {
  return database;
}

async function connectAndInitializeGps() {
  const connectionString = process.env.AZURE_DOCUMENT_DB;
  if (!connectionString) {
    throw new Error('AZURE_DOCUMENT_DB must contain the Azure DocumentDB MongoDB connection string.');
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
    throw new Error('Azure DocumentDB GPS initialization failed.', { cause: error });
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
  findGpsHistory,
  getDatabase,
  updateGpsAssignment,
  upsertGpsTelemetry,
};
