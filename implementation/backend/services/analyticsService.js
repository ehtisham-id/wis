const animalModel = require('../models/animalModel');

function getAnalytics() {
  const animals = animalModel.findAll();
  const counts = (key) => animals.reduce((result, animal) => {
    result[animal[key]] = (result[animal[key]] || 0) + 1;
    return result;
  }, {});
  const average = (key) => animals.length
    ? Number((animals.reduce((sum, animal) => sum + animal[key], 0) / animals.length).toFixed(2))
    : 0;
  return {
    totalAnimals: animals.length,
    healthy: animals.filter((animal) => animal.health === 'HEALTHY').length,
    warning: animals.filter((animal) => animal.health === 'WARNING').length,
    critical: animals.filter((animal) => animal.health === 'CRITICAL').length,
    avgTemp: average('temp'),
    avgHR: average('hr'),
    speciesCounts: counts('species'),
    zoneCounts: counts('zoneId'),
    activitySeries: Array.from({ length: 7 }, (_, index) => ({
      date: new Date(Date.now() - (6 - index) * 86_400_000).toISOString().slice(0, 10),
      activeAnimals: animals.filter((animal) => animal.speed > 0).length,
    })),
  };
}

module.exports = { getAnalytics };
