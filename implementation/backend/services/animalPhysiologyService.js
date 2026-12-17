const heartRateRanges = {
  'Punjab Urial': { resting: [48, 84], walking: [70, 120] },
  Markhor: { resting: [48, 84], walking: [70, 120] },
  'Snow Leopard': { resting: [40, 60], walking: [80, 140] },
  'Himalayan Brown Bear': { resting: [40, 70], walking: [65, 110] },
  'Sindh Ibex': { resting: [48, 84], walking: [70, 120] },
  Chinkara: { resting: [40, 80], walking: [90, 150] },
  Tiger: { resting: [40, 80], walking: [90, 160] },
  Lion: { resting: [40, 80], walking: [90, 160] },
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
