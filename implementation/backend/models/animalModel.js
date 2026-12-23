const seedData = require('../data/store');
const documentDb = require('../data/documentDb');
const { getRestingHeartRate } = require('../services/animalPhysiologyService');

const animals = seedData.animals;
const histories = new Map();
const maxHistoryPoints = 200;

function createInitialHistory(animal) {
  const now = Date.now();
  return Array.from({ length: 30 }, (_, index) => {
    const progress = (index + 1) / 30;
    return {
      lat: animal.lat + (animal.targetLat - animal.lat) * progress,
      lng: animal.lng + (animal.targetLng - animal.lng) * progress,
      time: new Date(now - (29 - index) * 60_000).toISOString(),
      speed: animal.speed,
      activity: animal.behavior,
    };
  });
}

animals.forEach((animal) => histories.set(animal.id, createInitialHistory(animal)));

function findAll() {
  return animals;
}

function findById(id) {
  return animals.find((animal) => animal.id === id) || null;
}

async function create(attributes) {
  const prefix = attributes.species.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 4) || 'ANML';
  const nextNumber = animals.reduce((max, animal) => {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(animal.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0) + 1;
  const now = new Date().toISOString();
  const animal = {
    ...attributes,
    id: `${prefix}-${String(nextNumber).padStart(3, '0')}`,
    behavior: 'GRAZING',
    health: 'HEALTHY',
    temp: 38.5,
    hr: getRestingHeartRate(attributes.species),
    speed: 0,
    targetLat: attributes.lat,
    targetLng: attributes.lng,
    createdAt: now,
    updatedAt: now,
  };
  await documentDb.insertRecord('animals', animal);
  animals.push(animal);
  histories.set(animal.id, []);
  await appendMovement(animal.id, {
    lat: animal.lat,
    lng: animal.lng,
    time: now,
    speed: animal.speed,
    activity: animal.behavior,
  });
  return animal;
}

async function update(id, changes) {
  const animal = findById(id);
  if (!animal) return null;
  const update = { ...changes, updatedAt: new Date().toISOString() };
  await documentDb.updateRecord('animals', id, update);
  Object.assign(animal, update);
  return animal;
}

async function appendMovement(id, point) {
  const history = histories.get(id);
  if (!history) return;
  await documentDb.appendHistory(id, point, maxHistoryPoints);
  history.push(point);
  if (history.length > maxHistoryPoints) history.splice(0, history.length - maxHistoryPoints);
}

function findHistory(id) {
  return histories.get(id) || [];
}

function replaceHistories(records) {
  histories.clear();
  records.forEach(({ animalId, points }) => histories.set(animalId, points));
}

module.exports = { appendMovement, create, findAll, findById, findHistory, replaceHistories, update };
