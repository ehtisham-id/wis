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
    const gpsGeofences = database.collection('gps_geofences');
    await gpsGeofences.createIndex({ geofenceId: 1 }, { unique: true });
    const gpsAnimals = database.collection('gps_animals');
    await gpsAnimals.createIndex({ animalId: 1 }, { unique: true });
    const gpsDeviceCollection = database.collection('gps_devices');
    let gpsDevices = await gpsDeviceCollection.find({}).toArray();
    for (const device of gpsDevices) {
      if (!device.animalId) continue;
      const animal = {
        animalId: device.animalId,
        animalName: device.animalName,
        species: device.species,
        breed: device.breed,
        gender: device.gender,
        age: device.age,
        weight: device.weight,
        imageUrl: device.imageUrl,
      };
      Object.keys(animal).forEach((field) => {
        if (animal[field] === undefined) delete animal[field];
      });
      await gpsAnimals.updateOne(
        { animalId: animal.animalId },
        { $setOnInsert: animal },
        { upsert: true },
      );
    }
    const savedAnimals = await gpsAnimals.find({}).toArray();
    for (const { _id, ...animal } of savedAnimals) {
      await gpsDeviceCollection.updateMany(
        { animalId: animal.animalId },
        { $set: animal },
      );
    }
    gpsDevices = await gpsDeviceCollection.find({}).toArray();
    const gpsDeviceModel = require('../models/gpsDeviceModel');
    await gpsDeviceModel.loadFromDatabase(
      gpsDevices.map(({ _id, ...device }) => device),
      [],
    );
    const animalModel = require('../models/animalModel');
    await animalModel.loadFromDatabase(savedAnimals.map(({ _id, ...animal }) => animal));
    const geofenceModel = require('../models/geofenceModel');
    const savedGeofences = await gpsGeofences.find({}).toArray();
    await geofenceModel.loadFromDatabase(savedGeofences.map(({ _id, ...geofence }) => geofence));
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

async function upsertGpsAnimal(animal) {
  if (!database) return { ...animal };
  await database.collection('gps_animals').updateOne(
    { animalId: animal.animalId },
    { $set: animal },
    { upsert: true },
  );
  await database.collection('gps_devices').updateMany(
    { animalId: animal.animalId },
    { $set: animal },
  );
  const saved = await database.collection('gps_animals').findOne({ animalId: animal.animalId });
  if (!saved) throw new Error(`Animal ${animal.animalId} could not be read after save.`);
  const { _id, ...fields } = saved;
  return fields;
}

async function clearGpsAnimalAssignments(animalId) {
  if (!database) return;
  await database.collection('gps_devices').updateMany(
    { animalId },
    {
      $unset: {
        animalId: '',
        animalName: '',
        species: '',
        breed: '',
        gender: '',
        age: '',
        weight: '',
        imageUrl: '',
      },
    },
  );
}

async function deleteGpsAnimal(animalId) {
  if (!database) return true;
  const result = await database.collection('gps_animals').deleteOne({ animalId });
  return result.deletedCount === 1;
}

async function deleteGpsDeviceAndHistory(deviceId) {
  if (!database) return true;
  await database.collection('gps_locations').deleteMany({ deviceId });
  const result = await database.collection('gps_devices').deleteOne({ deviceId });
  return result.deletedCount === 1;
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

async function upsertInitialAdmin(admin) {
  if (!database) return null;
  const collection = database.collection('admin_users');
  const { _id, ...fields } = admin;
  await collection.updateOne(
    { _id: 'admin' },
    { $set: fields, $setOnInsert: { _id: 'admin' } },
    { upsert: true },
  );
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

async function findGpsLocations({ deviceIds, from, to, limit = 200000 } = {}) {
  if (!database) return null;
  const query = {};
  if (Array.isArray(deviceIds)) {
    if (!deviceIds.length) return [];
    query.deviceId = { $in: deviceIds };
  }
  if (from || to) {
    query.lastSeen = {};
    if (from) query.lastSeen.$gte = from;
    if (to) query.lastSeen.$lte = to;
  }
  const points = await database.collection('gps_locations')
    .find(query)
    .sort({ lastSeen: 1, _id: 1 })
    .limit(limit)
    .toArray();
  return points.map(({ _id, ...point }) => point);
}

async function findGpsGeofences() {
  if (!database) return null;
  const geofences = await database.collection('gps_geofences').find({}).toArray();
  return geofences.map(({ _id, ...geofence }) => geofence);
}

async function upsertGpsGeofence(geofence) {
  if (!database) return { ...geofence };
  const { geofenceId, ...fields } = geofence;
  await database.collection('gps_geofences').updateOne(
    { geofenceId },
    { $set: fields, $setOnInsert: { geofenceId } },
    { upsert: true },
  );
  const saved = await database.collection('gps_geofences').findOne({ geofenceId });
  if (!saved) throw new Error(`Geofence ${geofenceId} could not be read after save.`);
  const { _id, ...result } = saved;
  return result;
}

async function deleteGpsGeofence(geofenceId) {
  if (!database) return true;
  const result = await database.collection('gps_geofences').deleteOne({ geofenceId });
  return result.deletedCount === 1;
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
  clearGpsAnimalAssignments,
  deleteGpsAnimal,
  deleteGpsDeviceAndHistory,
  deleteGpsGeofence,
  findAdminByEmail,
  findInitialAdmin,
  findGpsGeofences,
  findGpsHistory,
  findGpsLocations,
  getDatabase,
  markGpsDevicesOffline,
  upsertGpsAnimal,
  upsertGpsGeofence,
  upsertInitialAdmin,
  updateGpsAssignment,
  upsertGpsTelemetry,
};
