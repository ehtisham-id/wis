const earthRadiusMeters = 6_371_000;

const defaultOptions = {
  speedThresholdKmh: 0.5,
  minStopMinutes: 5,
  accuracyMaxM: 100,
  maxSpeedKmh: 150,
  maxGapMinutes: 60,
  gridSizeKm: 1,
  kdeBandwidthKm: null,
  kdeGridSize: 48,
  clusterEpsKm: 0.5,
  clusterMinPoints: 3,
  visitGapMinutes: 30,
};

const inactivityNote = 'GPS-based inactivity only shows that recorded movement stayed at or below the configured speed threshold. ' +
  'It does not confirm sleeping, feeding, or resting behaviour.';

const WGS84 = {
  semiMajorAxis: 6_378_137,
  flattening: 1 / 298.257223563,
  scaleFactor: 0.9996,
};

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

function toDegrees(radians) {
  return radians * 180 / Math.PI;
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function roundNullable(value, digits = 2) {
  return value === null || value === undefined || !Number.isFinite(value) ? null : round(value, digits);
}

function distanceBetweenMeters(first, second) {
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function bearingDegrees(first, second) {
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const y = Math.sin(longitudeDelta) * Math.cos(secondLatitude);
  const x = Math.cos(firstLatitude) * Math.sin(secondLatitude) -
    Math.sin(firstLatitude) * Math.cos(secondLatitude) * Math.cos(longitudeDelta);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function normalizeSignedDegrees(value) {
  let result = ((value + 180) % 360);
  if (result < 0) result += 360;
  return result - 180;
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

function numberOption(value, fallback, minimum, maximum) {
  if (value === undefined || value === null || value === '') return fallback;
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return fallback;
  return Math.min(maximum, Math.max(minimum, numericValue));
}

function normalizeOptions(options = {}) {
  return {
    speedThresholdKmh: numberOption(options.speedThresholdKmh, defaultOptions.speedThresholdKmh, 0, 300),
    minStopMinutes: numberOption(options.minStopMinutes, defaultOptions.minStopMinutes, 0, 10080),
    accuracyMaxM: numberOption(options.accuracyMaxM, defaultOptions.accuracyMaxM, 0, 1_000_000),
    maxSpeedKmh: numberOption(options.maxSpeedKmh, defaultOptions.maxSpeedKmh, 1, 1000),
    maxGapMinutes: numberOption(options.maxGapMinutes, defaultOptions.maxGapMinutes, 0.1, 525_600),
    gridSizeKm: numberOption(options.gridSizeKm, defaultOptions.gridSizeKm, 0.001, 1000),
    kdeBandwidthKm: options.kdeBandwidthKm === undefined || options.kdeBandwidthKm === null || options.kdeBandwidthKm === ''
      ? null
      : numberOption(options.kdeBandwidthKm, null, 0.001, 1000),
    kdeGridSize: Math.round(numberOption(options.kdeGridSize, defaultOptions.kdeGridSize, 10, 120)),
    clusterEpsKm: numberOption(options.clusterEpsKm, defaultOptions.clusterEpsKm, 0.001, 1000),
    clusterMinPoints: Math.round(numberOption(options.clusterMinPoints, defaultOptions.clusterMinPoints, 2, 1000)),
    visitGapMinutes: numberOption(options.visitGapMinutes, defaultOptions.visitGapMinutes, 0.1, 525_600),
  };
}

function preparedFix(point) {
  const timestamp = Date.parse(point.lastSeen);
  return {
    ...point,
    timestamp,
    lastSeenIso: new Date(timestamp).toISOString(),
    latitude: Number(point.latitude),
    longitude: Number(point.longitude),
    accuracy: Number.isFinite(point.accuracy) ? point.accuracy : null,
    altitude: Number.isFinite(point.altitude) ? point.altitude : null,
    speed: Number.isFinite(point.speed) ? point.speed : null,
    heading: Number.isFinite(point.heading) ? point.heading : null,
    deviceId: typeof point.deviceId === 'string' && point.deviceId ? point.deviceId : 'unknown-device',
    animalId: typeof point.animalId === 'string' && point.animalId ? point.animalId : null,
  };
}

function prepareFixes(points, thresholds) {
  const excluded = {
    simulatedOffset: 0,
    missingCoordinates: 0,
    invalidTimestamps: 0,
    inaccurateReadings: 0,
    duplicateTimestamps: 0,
  };
  const candidates = [];
  (Array.isArray(points) ? points : []).forEach((point) => {
    if (!point || typeof point !== 'object') {
      excluded.invalidTimestamps += 1;
      return;
    }
    const latitude = Number(point.latitude);
    const longitude = Number(point.longitude);
    const hasCoordinates = point.latitude !== null && point.latitude !== '' &&
      point.longitude !== null && point.longitude !== '' &&
      Number.isFinite(latitude) && Number.isFinite(longitude) &&
      latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
    if (!hasCoordinates) {
      excluded.missingCoordinates += 1;
      return;
    }
    const timestamp = Date.parse(point.lastSeen);
    if (!Number.isFinite(timestamp)) {
      excluded.invalidTimestamps += 1;
      return;
    }
    if (point.isSimulatedOffset === true) {
      excluded.simulatedOffset += 1;
      return;
    }
    const accuracy = point.accuracy === null || point.accuracy === undefined || point.accuracy === ''
      ? null
      : Number(point.accuracy);
    if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > thresholds.accuracyMaxM)) {
      excluded.inaccurateReadings += 1;
      return;
    }
    candidates.push(preparedFix(point));
  });

  candidates.sort((left, right) =>
    left.timestamp - right.timestamp || left.deviceId.localeCompare(right.deviceId));
  const seen = new Set();
  const validFixes = [];
  candidates.forEach((fix) => {
    const key = `${fix.deviceId}\u0000${fix.timestamp}`;
    if (seen.has(key)) {
      excluded.duplicateTimestamps += 1;
      return;
    }
    seen.add(key);
    validFixes.push(fix);
  });
  return { validFixes, excluded };
}

function groupByDevice(fixes) {
  const byDevice = new Map();
  fixes.forEach((fix) => {
    const list = byDevice.get(fix.deviceId) || [];
    list.push(fix);
    byDevice.set(fix.deviceId, list);
  });
  byDevice.forEach((list) => list.sort((left, right) => left.timestamp - right.timestamp));
  return byDevice;
}

function buildIntervals(byDevice, thresholds) {
  const intervals = [];
  byDevice.forEach((deviceFixes, deviceId) => {
    for (let index = 1; index < deviceFixes.length; index += 1) {
      const startFix = deviceFixes[index - 1];
      const endFix = deviceFixes[index];
      const deltaSeconds = (endFix.timestamp - startFix.timestamp) / 1000;
      if (deltaSeconds <= 0) continue;
      const distanceM = distanceBetweenMeters(startFix, endFix);
      const speedKmh = (distanceM / deltaSeconds) * 3.6;
      const isGap = deltaSeconds > thresholds.maxGapMinutes * 60;
      const isOutlier = speedKmh > thresholds.maxSpeedKmh;
      intervals.push({
        deviceId,
        index: index - 1,
        startFix,
        endFix,
        startTime: startFix.timestamp,
        endTime: endFix.timestamp,
        startTimeIso: startFix.lastSeenIso,
        endTimeIso: endFix.lastSeenIso,
        deltaSeconds,
        distanceM,
        speedKmh,
        isGap,
        isOutlier,
      });
    }
  });
  return intervals;
}

function removeIsolatedOutlierFixes(fixes, byDevice, thresholds) {
  let currentFixes = fixes;
  let currentByDevice = byDevice;
  let removedCount = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    const intervals = buildIntervals(currentByDevice, thresholds);
    const adjacent = new Map();
    intervals.forEach((interval) => {
      const startKey = `${interval.deviceId}\u0000${interval.startFix.timestamp}`;
      const endKey = `${interval.deviceId}\u0000${interval.endFix.timestamp}`;
      [startKey, endKey].forEach((key) => {
        const entries = adjacent.get(key) || [];
        entries.push(interval.isOutlier);
        adjacent.set(key, entries);
      });
    });
    const removeKeys = new Set();
    adjacent.forEach((flags, key) => {
      if (flags.length >= 2 && flags.every(Boolean)) removeKeys.add(key);
    });
    if (!removeKeys.size) break;
    removedCount += removeKeys.size;
    currentFixes = currentFixes.filter((fix) =>
      !removeKeys.has(`${fix.deviceId}\u0000${fix.timestamp}`));
    currentByDevice = groupByDevice(currentFixes);
  }
  return { fixes: currentFixes, byDevice: currentByDevice, removedCount };
}

function summarizeNumbers(values) {
  const finiteValues = values.filter((value) => Number.isFinite(value));
  if (!finiteValues.length) return { count: 0, minimum: null, maximum: null, average: null };
  return {
    count: finiteValues.length,
    minimum: round(Math.min(...finiteValues), 2),
    maximum: round(Math.max(...finiteValues), 2),
    average: round(finiteValues.reduce((sum, value) => sum + value, 0) / finiteValues.length, 2),
  };
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function bucketKey(timestamp, granularity) {
  const date = new Date(timestamp);
  if (granularity === 'daily') return date.toISOString().slice(0, 10);
  if (granularity === 'monthly') return date.toISOString().slice(0, 7);
  const weekDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNumber = weekDate.getUTCDay() || 7;
  weekDate.setUTCDate(weekDate.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(weekDate.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil((((weekDate - yearStart) / 86_400_000) + 1) / 7);
  return `${weekDate.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
}

function buildSeries(fixes, intervals, granularity) {
  const buckets = new Map();
  const ensure = (key) => {
    if (!buckets.has(key)) {
      buckets.set(key, { period: key, distanceM: 0, intervalSeconds: 0, fixCount: 0 });
    }
    return buckets.get(key);
  };
  fixes.forEach((fix) => ensure(bucketKey(fix.timestamp, granularity)).fixCount += 1);
  intervals.filter((interval) => !interval.isOutlier).forEach((interval) => {
    const bucket = ensure(bucketKey(interval.endTime, granularity));
    bucket.distanceM += interval.distanceM;
    bucket.intervalSeconds += interval.deltaSeconds;
  });
  return [...buckets.values()]
    .sort((left, right) => left.period.localeCompare(right.period))
    .map((bucket) => ({
      period: bucket.period,
      distanceKm: round(bucket.distanceM / 1000, 3),
      averageSpeedKmh: bucket.intervalSeconds > 0
        ? round((bucket.distanceM / bucket.intervalSeconds) * 3.6, 2)
        : null,
      observedSeconds: round(bucket.intervalSeconds, 1),
      fixCount: bucket.fixCount,
    }));
}

function utmZoneForLongitude(longitude) {
  return Math.min(60, Math.max(1, Math.floor((longitude + 180) / 6) + 1));
}

function projectUtm(latitude, longitude, zone, northern) {
  const { semiMajorAxis: a, flattening: f, scaleFactor: k0 } = WGS84;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const phi = toRadians(latitude);
  const lambda = toRadians(longitude);
  const lambda0 = toRadians((zone - 1) * 6 - 180 + 3);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);
  const N = a / Math.sqrt(1 - e2 * sinPhi ** 2);
  const T = tanPhi ** 2;
  const C = ep2 * cosPhi ** 2;
  const A = cosPhi * (lambda - lambda0);
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const M = a * (
    (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi -
    (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi) +
    (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) -
    (35 * e6 / 3072) * Math.sin(6 * phi)
  );
  const A2 = A * A;
  const A3 = A2 * A;
  const A4 = A3 * A;
  const A5 = A4 * A;
  const A6 = A5 * A;
  const easting = k0 * N * (
    A + (1 - T + C) * A3 / 6 +
    (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A5 / 120
  ) + 500000;
  let northing = k0 * (
    M + N * tanPhi * (
      A2 / 2 +
      (5 - T + 9 * C + 4 * C * C) * A4 / 24 +
      (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A6 / 720
    )
  );
  if (!northern) northing += 10_000_000;
  return { easting, northing };
}

function unprojectUtm(easting, northing, zone, northern) {
  const { semiMajorAxis: a, flattening: f, scaleFactor: k0 } = WGS84;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const sqrtOneMinus = Math.sqrt(1 - e2);
  const e1 = (1 - sqrtOneMinus) / (1 + sqrtOneMinus);
  const x = easting - 500000;
  const y = northern ? northing : northing - 10_000_000;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));
  const phi1 = mu +
    (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) +
    (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) +
    (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const tanPhi1 = Math.tan(phi1);
  const C1 = ep2 * cosPhi1 ** 2;
  const T1 = tanPhi1 ** 2;
  const N1 = a / Math.sqrt(1 - e2 * sinPhi1 ** 2);
  const R1 = a * (1 - e2) / ((1 - e2 * sinPhi1 ** 2) ** 1.5);
  const D = x / (N1 * k0);
  const D2 = D * D;
  const D3 = D2 * D;
  const D4 = D3 * D;
  const D5 = D4 * D;
  const D6 = D5 * D;
  const latitude = phi1 - (N1 * tanPhi1 / R1) * (
    D2 / 2 -
    (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D4 / 24 +
    (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D6 / 720
  );
  const longitude = toRadians((zone - 1) * 6 - 180 + 3) + (
    D -
    (1 + 2 * T1 + C1) * D3 / 6 +
    (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D5 / 120
  ) / cosPhi1;
  return { latitude: toDegrees(latitude), longitude: toDegrees(longitude) };
}

function convexHull(points) {
  if (points.length <= 1) return points.slice();
  const sorted = points.slice().sort((left, right) =>
    left.x - right.x || left.y - right.y);
  const unique = [];
  sorted.forEach((point) => {
    const previous = unique[unique.length - 1];
    if (!previous || Math.abs(previous.x - point.x) > 1e-6 || Math.abs(previous.y - point.y) > 1e-6) {
      unique.push(point);
    }
  });
  if (unique.length <= 2) return unique;
  const cross = (origin, first, second) =>
    (first.x - origin.x) * (second.y - origin.y) - (first.y - origin.y) * (second.x - origin.x);
  const lower = [];
  unique.forEach((point) => {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  });
  const upper = [];
  for (let index = unique.length - 1; index >= 0; index -= 1) {
    const point = unique[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function polygonAreaSquareMeters(points) {
  if (points.length < 3) return null;
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    area += current.x * next.y - next.x * current.y;
  }
  return Math.abs(area) / 2;
}

function mcpStats(projectedPoints, removeFraction) {
  const basePoints = projectedPoints.map((point) => ({
    x: Math.round(point.x * 100) / 100,
    y: Math.round(point.y * 100) / 100,
  }));
  const uniqueKeys = new Set(basePoints.map((point) => `${point.x},${point.y}`));
  if (uniqueKeys.size < 3) return { areaKm2: null, pointCount: 0, hull: [] };
  const points = [];
  const seen = new Set();
  basePoints.forEach((point) => {
    const key = `${point.x},${point.y}`;
    if (!seen.has(key)) {
      seen.add(key);
      points.push(point);
    }
  });
  let selected = points;
  if (removeFraction > 0) {
    const centroid = points.reduce((result, point) => ({
      x: result.x + point.x / points.length,
      y: result.y + point.y / points.length,
    }), { x: 0, y: 0 });
    const sortedByDistance = points.slice().sort((left, right) =>
      Math.hypot(right.x - centroid.x, right.y - centroid.y) -
      Math.hypot(left.x - centroid.x, left.y - centroid.y));
    const removeCount = Math.min(Math.ceil(points.length * removeFraction), Math.max(0, points.length - 3));
    selected = sortedByDistance.slice(removeCount);
  }
  if (selected.length < 3) return { areaKm2: null, pointCount: 0, hull: [] };
  const hull = convexHull(selected);
  const areaSquareMeters = polygonAreaSquareMeters(hull);
  if (areaSquareMeters === null) return { areaKm2: null, pointCount: hull.length, hull: [] };
  return {
    areaKm2: round(areaSquareMeters / 1_000_000, 4),
    pointCount: hull.length,
    hull,
  };
}

function kdeCoreAreaKm2(projectedPoints, thresholdOptions) {
  if (projectedPoints.length < 3) return { areaKm2: null, bandwidthKm: null, gridSize: null };
  const n = projectedPoints.length;
  const xValues = projectedPoints.map((point) => point.x / 1000);
  const yValues = projectedPoints.map((point) => point.y / 1000);
  const meanX = xValues.reduce((sum, value) => sum + value, 0) / n;
  const meanY = yValues.reduce((sum, value) => sum + value, 0) / n;
  const varianceX = xValues.reduce((sum, value) => sum + (value - meanX) ** 2, 0) / n;
  const varianceY = yValues.reduce((sum, value) => sum + (value - meanY) ** 2, 0) / n;
  const bandwidthKm = thresholdOptions.kdeBandwidthKm ??
    Math.max(0.05, (n ** (-1 / 6)) * Math.sqrt((varianceX + varianceY) / 2));
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minY = Math.min(...yValues);
  const maxY = Math.max(...yValues);
  const margin = bandwidthKm * 3;
  const extentMinX = minX - margin;
  const extentMaxX = maxX + margin;
  const extentMinY = minY - margin;
  const extentMaxY = maxY + margin;
  const gridSize = thresholdOptions.kdeGridSize;
  const cellWidth = (extentMaxX - extentMinX) / gridSize;
  const cellHeight = (extentMaxY - extentMinY) / gridSize;
  const cellAreaKm2 = cellWidth * cellHeight;
  if (!(cellAreaKm2 > 0)) return { areaKm2: null, bandwidthKm: round(bandwidthKm, 3), gridSize };
  const cells = [];
  let totalMass = 0;
  const bandwidthSquared = bandwidthKm * bandwidthKm;
  for (let row = 0; row < gridSize; row += 1) {
    const y = extentMinY + (row + 0.5) * cellHeight;
    for (let column = 0; column < gridSize; column += 1) {
      const x = extentMinX + (column + 0.5) * cellWidth;
      let weight = 0;
      for (let index = 0; index < n; index += 1) {
        const dx = x - xValues[index];
        const dy = y - yValues[index];
        weight += Math.exp(-0.5 * ((dx * dx + dy * dy) / bandwidthSquared));
      }
      const mass = weight * cellAreaKm2;
      totalMass += mass;
      cells.push(mass);
    }
  }
  if (!(totalMass > 0)) return { areaKm2: null, bandwidthKm: round(bandwidthKm, 3), gridSize };
  cells.sort((left, right) => right - left);
  let cumulative = 0;
  let selectedCells = 0;
  for (let index = 0; index < cells.length; index += 1) {
    cumulative += cells[index];
    selectedCells += 1;
    if (cumulative >= totalMass * 0.5) break;
  }
  return {
    areaKm2: round(selectedCells * cellAreaKm2, 4),
    bandwidthKm: round(bandwidthKm, 3),
    gridSize,
  };
}

function dbscanClusters(points, epsKm, minPoints) {
  const n = points.length;
  if (!n) return [];
  const cellSize = epsKm;
  const spatialGrid = new Map();
  const cellKey = (column, row) => `${column}:${row}`;
  points.forEach((point, index) => {
    const column = Math.floor(point.xKm / cellSize);
    const row = Math.floor(point.yKm / cellSize);
    const key = cellKey(column, row);
    const bucket = spatialGrid.get(key) || [];
    bucket.push(index);
    spatialGrid.set(key, bucket);
  });
  const neighborCache = new Map();
  const neighborsOf = (index) => {
    if (neighborCache.has(index)) return neighborCache.get(index);
    const point = points[index];
    const column = Math.floor(point.xKm / cellSize);
    const row = Math.floor(point.yKm / cellSize);
    const result = [];
    for (let dc = -1; dc <= 1; dc += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        const bucket = spatialGrid.get(cellKey(column + dc, row + dr));
        if (!bucket) continue;
        bucket.forEach((candidate) => {
          if (candidate === index) return;
          const other = points[candidate];
          if (Math.hypot(point.xKm - other.xKm, point.yKm - other.yKm) <= epsKm) {
            result.push(candidate);
          }
        });
      }
    }
    result.sort((left, right) => left - right);
    neighborCache.set(index, result);
    return result;
  };
  const labels = new Array(n).fill(undefined);
  let clusterCount = 0;
  for (let index = 0; index < n; index += 1) {
    if (labels[index] !== undefined) continue;
    const neighbors = neighborsOf(index);
    const neighborhood = [index, ...neighbors];
    if (neighborhood.length < minPoints) {
      labels[index] = -1;
      continue;
    }
    labels[index] = clusterCount;
    const queue = neighbors.slice();
    for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
      const candidate = queue[queueIndex];
      if (labels[candidate] === -1) labels[candidate] = clusterCount;
      if (labels[candidate] !== undefined) continue;
      labels[candidate] = clusterCount;
      const candidateNeighbors = neighborsOf(candidate);
      if (candidateNeighbors.length + 1 >= minPoints) {
        candidateNeighbors.forEach((neighbor) => {
          if (labels[neighbor] === undefined) queue.push(neighbor);
        });
      }
    }
    clusterCount += 1;
  }
  const clusters = [];
  for (let clusterIndex = 0; clusterIndex < clusterCount; clusterIndex += 1) {
    const members = [];
    for (let index = 0; index < n; index += 1) {
      if (labels[index] === clusterIndex) members.push(points[index]);
    }
    if (members.length) clusters.push(members);
  }
  return clusters;
}

function frequentLocations(fixes, thresholdOptions) {
  if (fixes.length < thresholdOptions.clusterMinPoints) return [];
  const projected = fixes.map((fix) => {
    const point = projectUtm(fix.latitude, fix.longitude, fix.utmZone, fix.northern);
    return { ...fix, xKm: point.easting / 1000, yKm: point.northing / 1000 };
  });
  const clusters = dbscanClusters(projected, thresholdOptions.clusterEpsKm, thresholdOptions.clusterMinPoints);
  const visitGapMs = thresholdOptions.visitGapMinutes * 60_000;
  return clusters.map((members) => {
    const sorted = members.slice().sort((left, right) => left.timestamp - right.timestamp);
    const latitude = sorted.reduce((sum, fix) => sum + fix.latitude, 0) / sorted.length;
    const longitude = sorted.reduce((sum, fix) => sum + fix.longitude, 0) / sorted.length;
    const visits = [];
    let visitStart = sorted[0].timestamp;
    let visitEnd = sorted[0].timestamp;
    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index].timestamp - visitEnd > visitGapMs) {
        visits.push({ startTime: visitStart, endTime: visitEnd });
        visitStart = sorted[index].timestamp;
      }
      visitEnd = sorted[index].timestamp;
    }
    visits.push({ startTime: visitStart, endTime: visitEnd });
    const totalDwellSeconds = visits.reduce((sum, visit) => sum + (visit.endTime - visit.startTime) / 1000, 0);
    return {
      center: { latitude: round(latitude, 6), longitude: round(longitude, 6) },
      observationCount: sorted.length,
      visitCount: visits.length,
      totalDwellSeconds: round(totalDwellSeconds, 1),
      averageVisitDurationSeconds: round(totalDwellSeconds / visits.length, 1),
      firstSeen: sorted[0].lastSeenIso,
      lastSeen: sorted[sorted.length - 1].lastSeenIso,
    };
  }).sort((left, right) =>
    right.visitCount - left.visitCount ||
    right.observationCount - left.observationCount ||
    right.totalDwellSeconds - left.totalDwellSeconds);
}

function buildHeatmap(fixes, intervals, projection, thresholds) {
  if (!fixes.length) {
    return { gridSizeKm: thresholds.gridSizeKm, cellCount: 0, cells: [] };
  }
  const cellSizeM = thresholds.gridSizeKm * 1000;
  const cellIndex = (fix) => {
    const point = projectUtm(fix.latitude, fix.longitude, projection.zone, projection.northern);
    return {
      x: Math.floor((point.easting - projection.originX) / cellSizeM),
      y: Math.floor((point.northing - projection.originY) / cellSizeM),
    };
  };
  const cells = new Map();
  const ensure = (key) => {
    if (!cells.has(key)) {
      cells.set(key, {
        observationCount: 0,
        timeSeconds: 0,
        latitudeSum: 0,
        longitudeSum: 0,
        locationCount: 0,
        indices: null,
      });
    }
    return cells.get(key);
  };
  fixes.forEach((fix) => {
    const indices = cellIndex(fix);
    const key = `${indices.x}:${indices.y}`;
    const cell = ensure(key);
    if (!cell.indices) cell.indices = indices;
    cell.observationCount += 1;
    cell.latitudeSum += fix.latitude;
    cell.longitudeSum += fix.longitude;
    cell.locationCount += 1;
  });
  intervals.filter((interval) => !interval.isOutlier && !interval.isGap).forEach((interval) => {
    const startIndices = cellIndex(interval.startFix);
    const endIndices = cellIndex(interval.endFix);
    const halfSeconds = interval.deltaSeconds / 2;
    const startCell = ensure(`${startIndices.x}:${startIndices.y}`);
    if (!startCell.indices) startCell.indices = startIndices;
    startCell.timeSeconds += halfSeconds;
    const endCell = ensure(`${endIndices.x}:${endIndices.y}`);
    if (!endCell.indices) endCell.indices = endIndices;
    endCell.timeSeconds += halfSeconds;
  });
  const gridCells = [...cells.values()].map((cell) => {
    const minX = projection.originX + cell.indices.x * cellSizeM;
    const minY = projection.originY + cell.indices.y * cellSizeM;
    const maxX = minX + cellSizeM;
    const maxY = minY + cellSizeM;
    const southWest = unprojectUtm(minX, minY, projection.zone, projection.northern);
    const northEast = unprojectUtm(maxX, maxY, projection.zone, projection.northern);
    return {
      cellId: `${cell.indices.x}:${cell.indices.y}`,
      observationCount: cell.observationCount,
      timeSeconds: round(cell.timeSeconds, 1),
      timeMinutes: round(cell.timeSeconds / 60, 2),
      centroid: {
        latitude: round(cell.latitudeSum / cell.locationCount, 6),
        longitude: round(cell.longitudeSum / cell.locationCount, 6),
      },
      bounds: [
        [round(southWest.latitude, 6), round(southWest.longitude, 6)],
        [round(northEast.latitude, 6), round(northEast.longitude, 6)],
      ],
    };
  }).sort((left, right) => right.observationCount - left.observationCount);
  return {
    gridSizeKm: thresholds.gridSizeKm,
    cellCount: gridCells.length,
    cells: gridCells,
  };
}

function insideGeofence(fix, geofence) {
  if (geofence.type === 'circle') {
    return distanceBetweenMeters(fix, geofence.center) <= geofence.radiusKm * 1000;
  }
  if (geofence.type === 'polygon' && Array.isArray(geofence.vertices) && geofence.vertices.length >= 3) {
    const x = fix.longitude;
    const y = fix.latitude;
    let inside = false;
    for (let index = 0, previous = geofence.vertices.length - 1;
      index < geofence.vertices.length;
      previous = index, index += 1) {
      const currentVertex = geofence.vertices[index];
      const previousVertex = geofence.vertices[previous];
      const xi = currentVertex.longitude;
      const yi = currentVertex.latitude;
      const xj = previousVertex.longitude;
      const yj = previousVertex.latitude;
      const intersects = ((yi > y) !== (yj > y)) &&
        (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }
  return false;
}

function geofenceCrossings(byDevice, geofences) {
  if (!Array.isArray(geofences) || !geofences.length) {
    return { geofenceCount: 0, entryCount: 0, exitCount: 0, crossings: [] };
  }
  const crossings = [];
  let entryCount = 0;
  let exitCount = 0;
  geofences.forEach((geofence) => {
    byDevice.forEach((fixes, deviceId) => {
      if (!fixes.length) return;
      let previouslyInside = insideGeofence(fixes[0], geofence);
      for (let index = 1; index < fixes.length; index += 1) {
        const fix = fixes[index];
        const currentlyInside = insideGeofence(fix, geofence);
        if (currentlyInside !== previouslyInside) {
          const type = currentlyInside ? 'entry' : 'exit';
          if (type === 'entry') entryCount += 1;
          else exitCount += 1;
          crossings.push({
            geofenceId: geofence.geofenceId,
            geofenceName: geofence.name,
            type,
            timestamp: fix.lastSeenIso,
            animalId: fix.animalId,
            deviceId,
            latitude: round(fix.latitude, 6),
            longitude: round(fix.longitude, 6),
          });
        }
        previouslyInside = currentlyInside;
      }
    });
  });
  crossings.sort((left, right) => left.timestamp.localeCompare(right.timestamp));
  return {
    geofenceCount: geofences.length,
    entryCount,
    exitCount,
    crossings,
  };
}

function elevationStatistics(byDevice, fixes) {
  const altitudes = fixes.map((fix) => fix.altitude).filter((altitude) => Number.isFinite(altitude));
  if (!altitudes.length) {
    return {
      sampleCount: 0,
      averageMeters: null,
      minimumMeters: null,
      maximumMeters: null,
      changeSampleCount: 0,
      totalGainMeters: null,
      totalLossMeters: null,
      maximumAscentMeters: null,
      maximumDescentMeters: null,
      averageChangeMeters: null,
    };
  }
  const changes = [];
  byDevice.forEach((deviceFixes) => {
    let previousAltitude = null;
    deviceFixes.forEach((fix) => {
      if (!Number.isFinite(fix.altitude)) return;
      if (previousAltitude !== null) changes.push(fix.altitude - previousAltitude);
      previousAltitude = fix.altitude;
    });
  });
  const totalGain = changes.filter((change) => change > 0).reduce((sum, change) => sum + change, 0);
  const totalLoss = changes.filter((change) => change < 0).reduce((sum, change) => sum + Math.abs(change), 0);
  return {
    sampleCount: altitudes.length,
    averageMeters: round(altitudes.reduce((sum, altitude) => sum + altitude, 0) / altitudes.length, 2),
    minimumMeters: round(Math.min(...altitudes), 2),
    maximumMeters: round(Math.max(...altitudes), 2),
    changeSampleCount: changes.length,
    totalGainMeters: changes.length ? round(totalGain, 2) : null,
    totalLossMeters: changes.length ? round(totalLoss, 2) : null,
    maximumAscentMeters: changes.length ? round(Math.max(...changes, 0), 2) : null,
    maximumDescentMeters: changes.length ? round(Math.max(...changes.map((change) => -change), 0), 2) : null,
    averageChangeMeters: changes.length
      ? round(changes.reduce((sum, change) => sum + change, 0) / changes.length, 2)
      : null,
  };
}

function describeFix(fix) {
  if (!fix) return null;
  return {
    deviceId: fix.deviceId,
    animalId: fix.animalId,
    lastSeen: fix.lastSeenIso,
    latitude: fix.latitude,
    longitude: fix.longitude,
    altitude: fix.altitude,
    speed: fix.speed,
    accuracy: fix.accuracy,
    heading: fix.heading,
  };
}

function analyze(points, { options = {}, geofences = [] } = {}) {
  const thresholds = normalizeOptions(options);
  const inputPoints = Array.isArray(points) ? points : [];
  const prepared = prepareFixes(inputPoints, thresholds);
  const cleaned = removeIsolatedOutlierFixes(prepared.validFixes, groupByDevice(prepared.validFixes), thresholds);
  const fixes = cleaned.fixes;
  const byDevice = cleaned.byDevice;
  const allIntervals = buildIntervals(byDevice, thresholds);
  const validIntervals = allIntervals.filter((interval) => !interval.isOutlier);
  const observedIntervals = validIntervals.filter((interval) => !interval.isGap);
  const outlierIntervals = allIntervals.filter((interval) => interval.isOutlier);
  const gapIntervals = validIntervals.filter((interval) => interval.isGap);

  const firstFix = fixes[0] || null;
  const lastFix = fixes[fixes.length - 1] || null;
  const totalElapsedSeconds = fixes.length > 1
    ? (lastFix.timestamp - firstFix.timestamp) / 1000
    : null;
  const totalDistanceMeters = validIntervals.reduce((sum, interval) => sum + interval.distanceM,
    0);
  const totalDistanceKm = totalDistanceMeters / 1000;
  const averageSpeedKmh = totalElapsedSeconds > 0
    ? (totalDistanceKm / (totalElapsedSeconds / 3600))
    : null;
  const intervalSpeeds = observedIntervals.map((interval) => interval.speedKmh);
  const meanIntervalSpeed = intervalSpeeds.length
    ? intervalSpeeds.reduce((sum, speed) => sum + speed, 0) / intervalSpeeds.length
    : null;
  const speedVariance = intervalSpeeds.length
    ? intervalSpeeds.reduce((sum, speed) => sum + (speed - meanIntervalSpeed) ** 2, 0) / intervalSpeeds.length
    : null;
  const speedStandardDeviation = speedVariance === null ? null : Math.sqrt(speedVariance);
  const displacementMeters = firstFix && lastFix && fixes.length > 1 && firstFix !== lastFix
    ? distanceBetweenMeters(firstFix, lastFix)
    : null;
  const pathEfficiencyPercent = displacementMeters !== null && totalDistanceMeters > 0
    ? (displacementMeters / totalDistanceMeters) * 100
    : null;

  const accelerations = [];
  byDevice.forEach((deviceFixes) => {
    const deviceIntervals = allIntervals.filter((interval) => interval.deviceId === deviceFixes[0]?.deviceId);
    for (let index = 1; index < deviceIntervals.length; index += 1) {
      const previous = deviceIntervals[index - 1];
      const current = deviceIntervals[index];
      if (previous.isOutlier || current.isOutlier || previous.isGap || current.isGap) continue;
      if (current.index !== previous.index + 1) continue;
      const previousMidpoint = (previous.startTime + previous.endTime) / 2;
      const currentMidpoint = (current.startTime + current.endTime) / 2;
      const deltaSeconds = (currentMidpoint - previousMidpoint) / 1000;
      if (!(deltaSeconds > 0)) continue;
      accelerations.push(((current.speedKmh - previous.speedKmh) / 3.6) / deltaSeconds);
    }
  });

  const turningAngles = [];
  const bearings = [];
  byDevice.forEach((deviceFixes) => {
    const deviceIntervals = allIntervals.filter((interval) => interval.deviceId === deviceFixes[0]?.deviceId);
    let previousBearing = null;
    let previousIndex = null;
    deviceIntervals.forEach((interval) => {
      if (interval.isOutlier || interval.isGap || interval.distanceM < 0.5) {
        previousBearing = null;
        previousIndex = null;
        return;
      }
      const bearing = bearingDegrees(interval.startFix, interval.endFix);
      bearings.push(bearing);
      if (previousBearing !== null && previousIndex !== null && interval.index === previousIndex + 1) {
        turningAngles.push(normalizeSignedDegrees(bearing - previousBearing));
      }
      previousBearing = bearing;
      previousIndex = interval.index;
    });
  });
  const meanSin = bearings.length
    ? bearings.reduce((sum, bearing) => sum + Math.sin(toRadians(bearing)), 0) / bearings.length
    : null;
  const meanCos = bearings.length
    ? bearings.reduce((sum, bearing) => sum + Math.cos(toRadians(bearing)), 0) / bearings.length
    : null;
  const directionConsistency = meanSin === null ? null : Math.hypot(meanSin, meanCos);
  const meanBearing = meanSin === null ? null : (toDegrees(Math.atan2(meanSin, meanCos)) + 360) % 360;

  const activeSeconds = observedIntervals
    .filter((interval) => interval.speedKmh > thresholds.speedThresholdKmh)
    .reduce((sum, interval) => sum + interval.deltaSeconds, 0);
  const inactiveSeconds = observedIntervals
    .filter((interval) => interval.speedKmh <= thresholds.speedThresholdKmh)
    .reduce((sum, interval) => sum + interval.deltaSeconds, 0);
  const totalObservedSeconds = activeSeconds + inactiveSeconds;
  const minStopSeconds = thresholds.minStopMinutes * 60;
  const stops = [];
  const movementEpisodes = [];
  byDevice.forEach((deviceFixes) => {
    if (!deviceFixes.length) return;
    const deviceIntervals = allIntervals.filter((interval) => interval.deviceId === deviceFixes[0].deviceId);
    let stopRun = null;
    let episodeRun = null;
    const closeStop = () => {
      if (!stopRun) return;
      const durationSeconds = (stopRun.endTime - stopRun.startTime) / 1000;
      if (durationSeconds >= minStopSeconds) stops.push(durationSeconds);
      stopRun = null;
    };
    const closeEpisode = () => {
      if (!episodeRun) return;
      movementEpisodes.push((episodeRun.endTime - episodeRun.startTime) / 1000);
      episodeRun = null;
    };
    deviceIntervals.forEach((interval) => {
      const usable = !interval.isOutlier && !interval.isGap;
      const stationary = usable && interval.speedKmh <= thresholds.speedThresholdKmh;
      const moving = usable && interval.speedKmh > thresholds.speedThresholdKmh;
      if (stationary) {
        closeEpisode();
        if (stopRun && interval.index === stopRun.lastIndex + 1) {
          stopRun.endTime = interval.endTime;
          stopRun.lastIndex = interval.index;
        } else {
          closeStop();
          stopRun = { startTime: interval.startTime, endTime: interval.endTime, lastIndex: interval.index };
        }
      } else {
        closeStop();
        if (moving) {
          if (episodeRun && interval.index === episodeRun.lastIndex + 1) {
            episodeRun.endTime = interval.endTime;
            episodeRun.lastIndex = interval.index;
          } else {
            closeEpisode();
            episodeRun = { startTime: interval.startTime, endTime: interval.endTime, lastIndex: interval.index };
          }
        } else {
          closeEpisode();
        }
      }
    });
    closeStop();
    closeEpisode();
  });
  const totalStopSeconds = stops.reduce((sum, duration) => sum + duration, 0);

  const meanLatitude = fixes.length
    ? fixes.reduce((sum, fix) => sum + fix.latitude, 0) / fixes.length
    : 0;
  const meanLongitude = fixes.length
    ? fixes.reduce((sum, fix) => sum + fix.longitude, 0) / fixes.length
    : 0;
  const projection = {
    crs: 'WGS 84 / UTM',
    zone: utmZoneForLongitude(meanLongitude),
    northern: meanLatitude >= 0,
    originX: 0,
    originY: 0,
  };
  const projectedWithUtm = fixes.map((fix) => {
    const point = projectUtm(fix.latitude, fix.longitude, projection.zone, projection.northern);
    return { ...fix, utmZone: projection.zone, northern: projection.northern, x: point.easting, y: point.northing };
  });
  if (projectedWithUtm.length) {
    const minX = Math.min(...projectedWithUtm.map((fix) => fix.x));
    const minY = Math.min(...projectedWithUtm.map((fix) => fix.y));
    projection.originX = Math.floor(minX / (thresholds.gridSizeKm * 1000)) * thresholds.gridSizeKm * 1000;
    projection.originY = Math.floor(minY / (thresholds.gridSizeKm * 1000)) * thresholds.gridSizeKm * 1000;
    projection.crs = `WGS 84 / UTM zone ${projection.zone}${projection.northern ? 'N' : 'S'}`;
  }
  const mcp100 = mcpStats(projectedWithUtm, 0);
  const mcp95 = mcpStats(projectedWithUtm, 0.05);
  const kde = kdeCoreAreaKm2(projectedWithUtm, thresholds);
  const heatmap = buildHeatmap(fixes, allIntervals, projection, thresholds);
  const clusters = frequentLocations(projectedWithUtm, thresholds);
  const geofencesResult = geofenceCrossings(byDevice, geofences);

  const coveredFixCount = cleaned.removedCount;
  const hasMovement = observedIntervals.length > 0;
  const rawAttributes = {
    reportedSpeedMps: summarizeNumbers(fixes.map((fix) => fix.speed)),
    accuracyMeters: summarizeNumbers(fixes.map((fix) => fix.accuracy)),
    altitudeMeters: summarizeNumbers(fixes.map((fix) => fix.altitude)),
    headingDegrees: summarizeNumbers(fixes.map((fix) => fix.heading)),
  };
  const raw = {
    totalRecords: inputPoints.length,
    validFixCount: fixes.length,
    excluded: {
      ...prepared.excluded,
      outlierFixes: cleaned.removedCount,
    },
    outlierIntervalCount: outlierIntervals.length,
    gapIntervalCount: gapIntervals.length,
    attributes: rawAttributes,
    firstValidFix: describeFix(firstFix),
    lastValidFix: describeFix(lastFix),
    deviceIds: [...new Set(fixes.map((fix) => fix.deviceId))],
    animalIds: [...new Set(fixes.map((fix) => fix.animalId).filter(Boolean))],
    elapsedSeconds: roundNullable(totalElapsedSeconds, 1),
  };

  const calculated = {
    movement: {
      averageSpeedKmh: roundNullable(averageSpeedKmh, 3),
      maximumSpeedKmh: intervalSpeeds.length ? round(Math.max(...intervalSpeeds), 3) : null,
      minimumSpeedKmh: intervalSpeeds.length ? round(Math.min(...intervalSpeeds), 3) : null,
      medianSpeedKmh: roundNullable(median(intervalSpeeds), 3),
      totalDistanceKm: round(totalDistanceKm, 3),
      displacementKm: roundNullable(displacementMeters === null ? null : displacementMeters / 1000, 3),
      pathEfficiencyPercent: roundNullable(pathEfficiencyPercent, 2),
      speedStandardDeviationKmh: roundNullable(speedStandardDeviation, 3),
      speedVarianceKmh2: roundNullable(speedVariance, 3),
      acceleration: {
        averageMps2: accelerations.length
          ? round(accelerations.reduce((sum, value) => sum + value, 0) / accelerations.length, 4) : null,
        meanAbsoluteMps2: accelerations.length
          ? round(accelerations.reduce((sum, value) => sum + Math.abs(value), 0) / accelerations.length, 4) : null,
        maximumMps2: accelerations.length ? round(Math.max(...accelerations), 4) : null,
        minimumMps2: accelerations.length ? round(Math.min(...accelerations), 4) : null,
        sampleCount: accelerations.length,
      },
      turningAngle: {
        averageAbsoluteDegrees: turningAngles.length
          ? round(turningAngles.reduce((sum, value) => sum + Math.abs(value), 0) / turningAngles.length, 2) : null,
        maximumAbsoluteDegrees: turningAngles.length
          ? round(Math.max(...turningAngles.map((value) => Math.abs(value))), 2) : null,
        averageSignedDegrees: turningAngles.length
          ? round(turningAngles.reduce((sum, value) => sum + value, 0) / turningAngles.length, 2) : null,
        sampleCount: turningAngles.length,
      },
      directionConsistency: {
        index: roundNullable(directionConsistency, 4),
        percent: roundNullable(directionConsistency === null ? null : directionConsistency * 100, 2),
        meanBearingDegrees: roundNullable(meanBearing, 2),
        sampleCount: bearings.length,
      },
      intervalCount: validIntervals.length,
      speedSampleCount: intervalSpeeds.length,
      totalElapsedSeconds: roundNullable(totalElapsedSeconds, 1),
      observedIntervalSeconds: round(observedIntervals.reduce((sum, interval) => sum + interval.deltaSeconds, 0), 1),
    },
    activity: {
      speedThresholdKmh: thresholds.speedThresholdKmh,
      minimumStopDurationSeconds: minStopSeconds,
      activeTimeSeconds: round(activeSeconds, 1),
      inactiveTimeSeconds: round(inactiveSeconds, 1),
      activeTimeHours: round(activeSeconds / 3600, 3),
      inactiveTimeHours: round(inactiveSeconds / 3600, 3),
      movementRatioPercent: totalObservedSeconds > 0
        ? round((activeSeconds / totalObservedSeconds) * 100, 2)
        : null,
      stopCount: stops.length,
      averageStopDurationSeconds: stops.length ? round(totalStopSeconds / stops.length, 1) : null,
      maximumStopDurationSeconds: stops.length ? round(Math.max(...stops), 1) : null,
      totalStopDurationSeconds: round(totalStopSeconds, 1),
      movementEpisodeCount: movementEpisodes.length,
      averageMovementEpisodeDurationSeconds: movementEpisodes.length
        ? round(movementEpisodes.reduce((sum, duration) => sum + duration, 0) / movementEpisodes.length, 1)
        : null,
      note: inactivityNote,
    },
    geography: {
      projection: {
        crs: projection.crs,
        utmZone: projection.zone,
        hemisphere: projection.northern ? 'N' : 'S',
      },
      homeRange: {
        mcp100Km2: mcp100.areaKm2,
        mcp95Km2: mcp95.areaKm2,
        coreHomeRange50KdeKm2: kde.areaKm2,
        mcp100HullPointCount: mcp100.pointCount,
        mcp95HullPointCount: mcp95.pointCount,
        kdeBandwidthKm: kde.bandwidthKm,
        kdeGridSize: kde.gridSize,
        method: '100% and 95% minimum convex polygons on UTM-projected coordinates; 50% core area from a Gaussian kernel density grid',
      },
      heatmap,
      frequentlyVisitedLocations: clusters.map((cluster, index) => ({
        rank: index + 1,
        ...cluster,
      })),
      elevation: elevationStatistics(byDevice, fixes),
      geofenceCrossings: geofencesResult,
    },
  };

  const series = {
    daily: buildSeries(fixes, allIntervals, 'daily'),
    weekly: buildSeries(fixes, allIntervals, 'weekly'),
    monthly: buildSeries(fixes, allIntervals, 'monthly'),
  };
  const sufficient = hasMovement || fixes.length >= 2;
  return {
    generatedAt: new Date().toISOString(),
    dataStatus: sufficient ? 'sufficient' : 'insufficient',
    message: sufficient ? null : 'Insufficient GPS data',
    thresholds,
    raw,
    calculated,
    series,
    metadata: {
      distanceFormula: 'Haversine with Earth radius 6,371,000 m',
      speedFormula: 'interval speed = interval distance / interval elapsed time; average speed = valid total distance / total elapsed time',
      accelerationFormula: 'change in interval speed (m/s) divided by elapsed time between consecutive interval midpoints',
      directionConsistencyFormula: 'R = |mean unit bearing vector| from movement bearings (0 to 1)',
      outliers: `interval speeds above ${thresholds.maxSpeedKmh} km/h are excluded; isolated outlier fixes and gaps over ${thresholds.maxGapMinutes} minutes are filtered`,
      coveredOutlierFixCount: coveredFixCount,
    },
  };
}

module.exports = {
  analyze,
  bearingDegrees,
  distanceBetweenMeters,
  projectUtm,
  summarize,
  unprojectUtm,
};
