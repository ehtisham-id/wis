const ApiError = require('../exceptions/ApiError');
const animalModel = require('../models/animalModel');
const { getHeartRateRange } = require('./animalPhysiologyService');
const { assertOneOf, getDateRange } = require('./validationService');

const metrics = ['temp', 'hr', 'movement'];

function list(query) {
  const { from, to } = getDateRange(query);
  if (query.metric) assertOneOf(query.metric, metrics, 'metric');
  if (query.animalId && !animalModel.findById(query.animalId)) {
    throw new ApiError(404, 'Animal not found', 'animalId');
  }

  const animals = query.animalId
    ? [animalModel.findById(query.animalId)]
    : animalModel.findAll();
  const items = animals.flatMap((animal) => Array.from({ length: 24 }, (_, index) => {
    const timestamp = new Date(Date.now() - (23 - index) * 60 * 60_000).toISOString();
    const [minimumHeartRate, maximumHeartRate] = getHeartRateRange(
      animal.species,
      animal.behavior === 'WALKING',
    );
    return {
      animalId: animal.id,
      timestamp,
      temperature: query.metric && query.metric !== 'temp'
        ? null
        : Number((animal.temp + Math.sin(index / 3) * 0.2).toFixed(1)),
      heartRate: query.metric && query.metric !== 'hr'
        ? null
        : Math.max(minimumHeartRate, Math.min(maximumHeartRate, Math.round(animal.hr + Math.sin(index / 4) * 4))),
      movement: query.metric && query.metric !== 'movement'
        ? null
        : Number((animal.speed + Math.max(0, Math.sin(index / 2)) * 0.5).toFixed(2)),
      behavior: query.metric && query.metric !== 'movement' ? null : animal.behavior,
    };
  })).filter((item) => {
    const date = new Date(item.timestamp);
    return (!from || date >= from) && (!to || date <= to);
  });
  return { items };
}

module.exports = { list };
