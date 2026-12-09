const heartRateRanges = {
  Cow: { resting: [48, 84], walking: [70, 110] },
  Deer: { resting: [40, 80], walking: [90, 150] },
  Bear: { resting: [40, 70], walking: [65, 110] },
  Wolf: { resting: [60, 100], walking: [100, 160] },
  Tiger: { resting: [56, 100], walking: [90, 150] },
  Elephant: { resting: [25, 35], walking: [35, 60] },
};

function getHeartRateRange(species, walking = false) {
  const profile = heartRateRanges[species] || { resting: [50, 90], walking: [70, 120] };
  return profile[walking ? 'walking' : 'resting'];
}

function getRestingHeartRate(species) {
  const [minimum, maximum] = getHeartRateRange(species);
  return Math.round((minimum + maximum) / 2);
}

module.exports = { getHeartRateRange, getRestingHeartRate };
