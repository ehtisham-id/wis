const { MongoClient } = require('mongodb');
const ApiError = require('../exceptions/ApiError');

let client = null;
let database = null;

function getDatabase() {
  return database;
}

async function seedAndLoadCollection(db, name, seedRecords, targetRecords, key = 'id', additiveSeedIds = []) {
  const collection = db.collection(name);
  await collection.createIndex({ [key]: 1 }, { unique: true });

  if (await collection.countDocuments({}) === 0 && seedRecords.length) {
    try {
      await collection.insertMany(seedRecords, { ordered: false });
    } catch (error) {
      const writeErrors = error.writeErrors || [];
      const duplicateOnly = writeErrors.length > 0
        ? writeErrors.every((writeError) => writeError.code === 11000)
        : error.code === 11000;
      if (!duplicateOnly) throw error;
    }
  } else {
    const additiveIds = new Set(additiveSeedIds);
    for (const record of seedRecords) {
      if (additiveIds.has(record[key])) {
        await collection.updateOne(
          { [key]: record[key] },
          { $setOnInsert: record },
          { upsert: true },
        );
      }
    }
  }

  const records = await collection.find({}).toArray();
  targetRecords.splice(0, targetRecords.length, ...records.map(({ _id, ...record }) => record));
}

async function connectAndSeed() {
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

    const seedData = require('./store');
    const animalModel = require('../models/animalModel');
    await seedAndLoadCollection(database, 'animals', seedData.animals, seedData.animals, 'id', seedData.additiveSeedIds.animals);
    await seedAndLoadCollection(database, 'zones', seedData.zones, seedData.zones, 'id', seedData.additiveSeedIds.zones);
    await seedAndLoadCollection(database, 'incidents', seedData.incidents, seedData.incidents);
    await seedAndLoadCollection(database, 'tasks', seedData.tasks, seedData.tasks);
    await seedAndLoadCollection(database, 'devices', seedData.devices, seedData.devices);
    await seedAndLoadCollection(database, 'users', seedData.users, seedData.users);
    await database.collection('users').createIndex({ email: 1 }, { unique: true });
    await database.collection('mobile_locations').createIndex({ id: 1 }, { unique: true });

    const animalIds = seedData.animals.map((animal) => animal.id);
    const historySeed = animalIds.map((animalId) => ({
      animalId,
      points: animalModel.findHistory(animalId),
    }));
    const historyRecords = [];
    await seedAndLoadCollection(database, 'animal_history', historySeed, historyRecords, 'animalId', seedData.additiveSeedIds.animals);
    animalModel.replaceHistories(historyRecords);
  } catch (error) {
    database = null;
    await client.close();
    client = null;
    throw new Error('Azure DocumentDB connection or seed initialization failed.', { cause: error });
  }
}

async function insertRecord(collectionName, record) {
  if (!database) return;
  try {
    await database.collection(collectionName).insertOne(record);
  } catch (error) {
    if (error.code === 11000) {
      const field = error.keyPattern?.email ? 'email' : 'id';
      const label = field === 'email' ? 'Email is already registered' : 'Record ID already exists';
      throw new ApiError(409, label, field);
    }
    throw error;
  }
}

async function updateRecord(collectionName, id, changes) {
  if (!database) return;
  const result = await database.collection(collectionName).updateOne({ id }, { $set: changes });
  if (result.matchedCount !== 1) {
    throw new Error(`The persisted ${collectionName} record could not be found for update.`);
  }
}

async function findRecord(collectionName, id) {
  if (!database) return null;
  const record = await database.collection(collectionName).findOne({ id });
  if (!record) return null;
  const { _id, ...fields } = record;
  return fields;
}

async function upsertRecord(collectionName, id, changes) {
  if (!database) return;
  await database.collection(collectionName).updateOne(
    { id },
    { $set: { ...changes, id } },
    { upsert: true },
  );
}

async function appendHistory(animalId, point, maxHistoryPoints) {
  if (!database) return;
  await database.collection('animal_history').updateOne(
    { animalId },
    { $push: { points: { $each: [point], $slice: -maxHistoryPoints } } },
    { upsert: true },
  );
}

async function close() {
  const connectedClient = client;
  client = null;
  database = null;
  if (connectedClient) await connectedClient.close();
}

module.exports = {
  appendHistory,
  close,
  connectAndSeed,
  findRecord,
  getDatabase,
  insertRecord,
  updateRecord,
  upsertRecord,
};
