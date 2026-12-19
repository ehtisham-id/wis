const earthRadiusMeters = 6_371_008.8;

function distanceBetweenMeters(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function summarize(points) {
  const fixes = points
    .filter((point) =>
      point.isSimulatedOffset !== true &&
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude))
    .sort((left, right) => Date.parse(left.lastSeen) - Date.parse(right.lastSeen));
  const speeds = fixes
    .map((point) => point.speed)
    .filter((speed) => Number.isFinite(speed) && speed >= 0);

  let distanceMeters = 0;
  for (let index = 1; index < fixes.length; index += 1) {
    distanceMeters += distanceBetweenMeters(fixes[index - 1], fixes[index]);
  }

  const timestamps = fixes.map((point) => Date.parse(point.lastSeen)).filter(Number.isFinite);
  const durationSeconds = timestamps.length > 1
    ? Math.max(...timestamps) - Math.min(...timestamps)
    : null;

  return {
    fixCount: fixes.length,
    speedSampleCount: speeds.length,
    distanceMeters: Number(distanceMeters.toFixed(2)),
    averageSpeedMps: speeds.length
      ? Number((speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length).toFixed(2))
      : null,
    maxSpeedMps: speeds.length ? Number(Math.max(...speeds).toFixed(2)) : null,
    durationSeconds: durationSeconds === null ? null : Math.round(durationSeconds / 1000),
  };
}

module.exports = { summarize };
