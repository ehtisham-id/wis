const documentDb = require('../data/documentDb');
const gpsDeviceModel = require('./gpsDeviceModel');

const animals = new Map();

function findAll() {
  const deviceIdsByAnimal = new Map();
  gpsDeviceModel.findAll().forEach((device) => {
    if (!device.animalId) return;
    const deviceIds = deviceIdsByAnimal.get(device.animalId) || [];
    deviceIds.push(device.deviceId);
    deviceIdsByAnimal.set(device.animalId, deviceIds);
  });

  return [...animals.values()]
    .map((animal) => ({
      ...animal,
      deviceIds: deviceIdsByAnimal.get(animal.animalId) || [],
    }))
    .sort((left, right) => left.animalName.localeCompare(right.animalName));
}

function findById(animalId) {
  const animal = animals.get(animalId);
  return animal ? { ...animal } : null;
}

async function upsert(animal) {
  const saved = await documentDb.upsertGpsAnimal(animal);
  animals.set(saved.animalId, { ...saved });
  gpsDeviceModel.updateAnimalAssignments(saved);
  return { ...saved };
}

async function update(animalId, animal) {
  if (!animals.has(animalId)) return null;
  return upsert({ ...animal, animalId });
}

async function remove(animalId) {
  const animal = animals.get(animalId);
  if (!animal) return null;
  await gpsDeviceModel.clearAnimalAssignments(animalId);
  const deleted = await documentDb.deleteGpsAnimal(animalId);
  if (!deleted) return null;
  animals.delete(animalId);
  return { ...animal };
}

async function loadFromDatabase(savedAnimals) {
  animals.clear();
  savedAnimals.forEach((animal) => animals.set(animal.animalId, { ...animal }));
}

module.exports = { findAll, findById, loadFromDatabase, remove, update, upsert };
