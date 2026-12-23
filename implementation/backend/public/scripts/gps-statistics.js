(() => {
  const insufficientText = 'Insufficient GPS data';
  const dashboard = window.WIS_GPS_DASHBOARD;
  const byId = (id) => document.getElementById(id);
  const statisticsPage = byId('page-statistics');
  if (!statisticsPage) return;
  const dashboardApi = dashboard || {
    requestJson: async (path) => {
      const response = await fetch(path, { headers: { Accept: 'application/json' } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
      return result;
    },
    showToast: () => {},
    showMapPage: () => document.querySelector('.nav-item[data-page="map"]')?.click(),
    getFullMap: () => null,
  };

  let initialized = false;
  let currentStatistics = null;
  let heatmapLayer = null;
  let activeRange = 'all';

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };

  const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
  const displayValue = (value, formatter, fallback = insufficientText) =>
    value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))
      ? fallback
      : formatter(value);

  function formatNumber(value, digits = 2, suffix = '') {
    if (!isFiniteNumber(value)) return insufficientText;
    return `${value.toFixed(digits)}${suffix}`;
  }

  function formatKm(value, digits = 3) {
    if (!isFiniteNumber(value)) return insufficientText;
    return `${value.toFixed(digits)} km`;
  }

  function formatKm2(value) {
    if (!isFiniteNumber(value)) return insufficientText;
    return `${value.toFixed(4)} km²`;
  }

  function formatPercent(value) {
    if (!isFiniteNumber(value)) return insufficientText;
    return `${value.toFixed(2)}%`;
  }

  function formatHoursMinutes(seconds) {
    if (!isFiniteNumber(seconds)) return insufficientText;
    const totalMinutes = Math.floor(seconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (!totalMinutes && seconds > 0) return `${Math.round(seconds)} seconds`;
    return `${hours}h ${minutes}m`;
  }

  function formatDuration(seconds) {
    if (!isFiniteNumber(seconds)) return insufficientText;
    if (seconds < 60) return `${Math.round(seconds)} s`;
    return formatHoursMinutes(seconds);
  }

  function formatTimestamp(value) {
    if (!value) return insufficientText;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? insufficientText : date.toLocaleString();
  }

  function formatCoordinates(latitude, longitude) {
    if (!isFiniteNumber(latitude) || !isFiniteNumber(longitude)) return insufficientText;
    return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  }

  function clearElement(node) {
    if (node) node.replaceChildren();
  }

  function renderStatCards(containerId, items) {
    const container = byId(containerId);
    if (!container) return;
    clearElement(container);
    items.forEach((item) => {
      const card = element('div', 'stat-card');
      card.appendChild(element('div', 'stat-card-label', item.label));
      const value = element('div', `stat-card-value${item.small ? ' gps-stat-value-small' : ''}`, item.value);
      card.appendChild(value);
      if (item.sub) card.appendChild(element('div', 'stat-card-sub', item.sub));
      container.appendChild(card);
    });
  }

  function renderTable(containerId, columns, rows, emptyMessage) {
    const container = byId(containerId);
    if (!container) return;
    clearElement(container);
    if (!rows.length) {
      container.appendChild(element('div', 'gps-table-empty', emptyMessage));
      return;
    }
    const table = element('table', 'gps-stats-table');
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    columns.forEach((column) => headerRow.appendChild(element('th', '', column)));
    thead.appendChild(headerRow);
    table.appendChild(thead);
    const tbody = document.createElement('tbody');
    rows.forEach((row) => {
      const tableRow = document.createElement('tr');
      row.forEach((cell) => {
        const tableCell = element('td');
        if (cell instanceof Node) tableCell.appendChild(cell);
        else tableCell.textContent = cell === null || cell === undefined ? '—' : String(cell);
        tableRow.appendChild(tableCell);
      });
      tbody.appendChild(tableRow);
    });
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function buildQueryString() {
    const params = new URLSearchParams();
    const target = byId('statisticsTargetSelect')?.value || '';
    if (target.startsWith('animal:')) params.set('animalId', target.slice('animal:'.length));
    else if (target.startsWith('device:')) params.set('deviceId', target.slice('device:'.length));
    if (activeRange !== 'all') {
      const rangeMs = {
        '24h': 24 * 60 * 60 * 1000,
        '7d': 7 * 24 * 60 * 60 * 1000,
        '30d': 30 * 24 * 60 * 60 * 1000,
      }[activeRange];
      if (rangeMs) {
        const now = Date.now();
        params.set('from', new Date(now - rangeMs).toISOString());
        params.set('to', new Date(now).toISOString());
      }
    }
    return params.toString();
  }

  function showStatus(message) {
    const status = byId('statisticsStatus');
    if (status) status.textContent = message;
  }

  function renderRawSummary(data) {
    const raw = data.raw;
    const attributes = raw.attributes;
    renderStatCards('statisticsRawSummary', [
      { label: 'Total GPS records', value: String(raw.totalRecords) },
      { label: 'Valid fixes used', value: String(raw.validFixCount) },
      { label: 'First valid fix', value: formatTimestamp(raw.firstValidFix?.lastSeen), small: true },
      { label: 'Last valid fix', value: formatTimestamp(raw.lastValidFix?.lastSeen), small: true },
      { label: 'Elapsed time', value: formatDuration(raw.elapsedSeconds), small: true },
      { label: 'Reported speed (raw)', value: displayValue(attributes.reportedSpeedMps.average, (value) => `${value.toFixed(2)} m/s`), sub: `${attributes.reportedSpeedMps.count} readings` },
      { label: 'Accuracy (raw)', value: displayValue(attributes.accuracyMeters.average, (value) => `${value.toFixed(2)} m`), sub: `${attributes.accuracyMeters.count} readings` },
      { label: 'Altitude (raw)', value: displayValue(attributes.altitudeMeters.average, (value) => `${value.toFixed(2)} m`), sub: `${attributes.altitudeMeters.count} readings` },
    ]);
    const excluded = raw.excluded;
    const note = byId('statisticsExclusions');
    if (note) {
      note.textContent = `Excluded records — simulated offsets: ${excluded.simulatedOffset}, missing coordinates: ${excluded.missingCoordinates}, ` +
        `invalid timestamps: ${excluded.invalidTimestamps}, inaccurate readings: ${excluded.inaccurateReadings}, ` +
        `duplicate timestamps: ${excluded.duplicateTimestamps}, outlier fixes: ${excluded.outlierFixes}. ` +
        `Outlier intervals excluded: ${raw.outlierIntervalCount}; long gap intervals: ${raw.gapIntervalCount}.`;
    }
  }

  function renderMovement(data) {
    const movement = data.calculated.movement;
    renderStatCards('statisticsMovementStats', [
      { label: 'Average Speed', value: displayValue(movement.averageSpeedKmh, (value) => `${value.toFixed(2)} km/h`), sub: 'Total distance ÷ total elapsed time' },
      { label: 'Maximum Speed', value: displayValue(movement.maximumSpeedKmh, (value) => `${value.toFixed(2)} km/h`), sub: 'Outliers filtered' },
      { label: 'Minimum Speed', value: displayValue(movement.minimumSpeedKmh, (value) => `${value.toFixed(2)} km/h`), sub: 'Valid interval speeds' },
      { label: 'Median Speed', value: displayValue(movement.medianSpeedKmh, (value) => `${value.toFixed(2)} km/h`) },
      { label: 'Total Distance', value: formatKm(movement.totalDistanceKm), sub: 'Haversine consecutive fixes' },
      { label: 'Displacement', value: formatKm(movement.displacementKm), sub: 'First to last valid fix' },
      { label: 'Path Efficiency', value: formatPercent(movement.pathEfficiencyPercent), sub: 'Displacement ÷ total distance' },
      { label: 'Speed Standard Deviation', value: displayValue(movement.speedStandardDeviationKmh, (value) => `${value.toFixed(3)} km/h`) },
      { label: 'Speed Variance', value: displayValue(movement.speedVarianceKmh2, (value) => `${value.toFixed(3)} (km/h)²`) },
      { label: 'Acceleration', value: displayValue(movement.acceleration.averageMps2, (value) => `${value.toFixed(4)} m/s²`), sub: `${movement.acceleration.sampleCount} interval changes` },
      { label: 'Turning Angle', value: displayValue(movement.turningAngle.averageAbsoluteDegrees, (value) => `${value.toFixed(2)}°`), sub: `${movement.turningAngle.sampleCount} direction changes` },
      { label: 'Direction Consistency', value: displayValue(movement.directionConsistency.index, (value) => `${value.toFixed(3)} (${(value * 100).toFixed(1)}%)`), sub: `Circular index · mean bearing ${displayValue(movement.directionConsistency.meanBearingDegrees, (value) => `${value.toFixed(1)}°`)}` },
    ]);
  }

  function renderSeries(data) {
    const columns = ['Period', 'Distance (km)', 'Avg speed (km/h)', 'Observed time', 'Fixes'];
    [['daily', 'statisticsDailySeries'], ['weekly', 'statisticsWeeklySeries'], ['monthly', 'statisticsMonthlySeries']]
      .forEach(([key, containerId]) => {
        const rows = (data.series[key] || []).map((bucket) => [
          bucket.period,
          displayValue(bucket.distanceKm, (value) => value.toFixed(3)),
          displayValue(bucket.averageSpeedKmh, (value) => value.toFixed(2)),
          formatDuration(bucket.observedSeconds),
          bucket.fixCount,
        ]);
        renderTable(containerId, columns, rows, insufficientText);
      });
  }

  function renderActivity(data) {
    const activity = data.calculated.activity;
    const movement = data.calculated.movement;
    const hasIntervals = movement.speedSampleCount > 0;
    renderStatCards('statisticsActivityStats', [
      { label: 'Active Time', value: hasIntervals ? formatHoursMinutes(activity.activeTimeSeconds) : insufficientText, sub: `Above ${activity.speedThresholdKmh} km/h` },
      { label: 'Inactive Time', value: hasIntervals ? formatHoursMinutes(activity.inactiveTimeSeconds) : insufficientText, sub: `At or below ${activity.speedThresholdKmh} km/h` },
      { label: 'Movement Ratio', value: hasIntervals ? formatPercent(activity.movementRatioPercent) : insufficientText, sub: 'Active time ÷ observed time' },
      { label: 'Stop Count', value: hasIntervals ? String(activity.stopCount) : insufficientText, sub: `Stops ≥ ${activity.minimumStopDurationSeconds / 60} min` },
      { label: 'Average Stop Duration', value: hasIntervals ? formatDuration(activity.averageStopDurationSeconds) : insufficientText },
      { label: 'Maximum Stop Duration', value: hasIntervals ? formatDuration(activity.maximumStopDurationSeconds) : insufficientText },
      { label: 'Movement Episodes', value: hasIntervals ? String(activity.movementEpisodeCount) : insufficientText },
      { label: 'Avg Movement Episode', value: hasIntervals ? formatDuration(activity.averageMovementEpisodeDurationSeconds) : insufficientText },
    ]);
    const note = byId('statisticsActivityNote');
    if (note) note.textContent = activity.note;
  }

  function renderGeography(data) {
    const geography = data.calculated.geography;
    const homeRange = geography.homeRange;
    const elevation = geography.elevation;
    renderStatCards('statisticsGeographyStats', [
      { label: 'Home Range — 100% MCP', value: formatKm2(homeRange.mcp100Km2), sub: `${homeRange.mcp100HullPointCount} hull points` },
      { label: 'Home Range — 95% MCP', value: formatKm2(homeRange.mcp95Km2), sub: `${homeRange.mcp95HullPointCount} hull points` },
      { label: 'Core Home Range — 50% KDE', value: formatKm2(homeRange.coreHomeRange50KdeKm2), sub: `Bandwidth ${displayValue(homeRange.kdeBandwidthKm, (value) => `${value.toFixed(3)} km`)}` },
      { label: 'Heatmap Grid Cells', value: geography.heatmap.cellCount ? String(geography.heatmap.cellCount) : insufficientText, sub: `${geography.heatmap.gridSizeKm} km grid` },
      { label: 'Frequent Locations', value: geography.frequentlyVisitedLocations.length ? String(geography.frequentlyVisitedLocations.length) : '0', sub: 'Repeated-location clusters' },
    ]);
    const projectionNote = byId('statisticsProjectionNote');
    if (projectionNote) {
      projectionNote.textContent = `Projected CRS: ${geography.projection.crs}. ${homeRange.method}. ` +
        `KDE grid: ${homeRange.kdeGridSize || '—'} × ${homeRange.kdeGridSize || '—'}.`;
    }
    renderElevation(elevation);
    renderHeatmapTable(geography.heatmap);
    renderFrequentLocations(geography.frequentlyVisitedLocations);
  }

  function renderElevation(elevation) {
    renderStatCards('statisticsElevationStats', [
      { label: 'Average Altitude', value: displayValue(elevation.averageMeters, (value) => `${value.toFixed(2)} m`), sub: `${elevation.sampleCount} altitude readings` },
      { label: 'Minimum Altitude', value: displayValue(elevation.minimumMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Maximum Altitude', value: displayValue(elevation.maximumMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Total Elevation Gain', value: displayValue(elevation.totalGainMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Total Elevation Loss', value: displayValue(elevation.totalLossMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Maximum Ascent', value: displayValue(elevation.maximumAscentMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Maximum Descent', value: displayValue(elevation.maximumDescentMeters, (value) => `${value.toFixed(2)} m`) },
      { label: 'Average Elevation Change', value: displayValue(elevation.averageChangeMeters, (value) => `${value.toFixed(2)} m`), sub: `${elevation.changeSampleCount} consecutive changes` },
    ]);
  }

  function renderHeatmapTable(heatmap) {
    const summary = byId('statisticsHeatmapSummary');
    if (summary) {
      const hottest = heatmap.cells[0];
      summary.textContent = heatmap.cells.length
        ? `${heatmap.cellCount} occupied cell(s) at ${heatmap.gridSizeKm} km grid resolution. ` +
          (hottest ? `Hottest cell: ${hottest.observationCount} observations, estimated ${Number(hottest.timeMinutes).toFixed(1)} min. ` : '') +
          'Time-weighted values split each valid interval between its start and end cells.'
        : 'No heatmap cells are available for the selected filters.';
    }
    const rows = (heatmap.cells || []).slice(0, 100).map((cell, index) => [
      index + 1,
      formatCoordinates(cell.centroid.latitude, cell.centroid.longitude),
      cell.observationCount,
      displayValue(cell.timeMinutes, (value) => `${value.toFixed(2)} min`),
      cell.cellId,
    ]);
    renderTable('statisticsHeatmapTable', ['#', 'Cell centre', 'Observations', 'Estimated time', 'Cell ID'], rows, insufficientText);
  }

  function renderFrequentLocations(locations) {
    const rows = (locations || []).map((location) => [
      location.rank,
      formatCoordinates(location.center.latitude, location.center.longitude),
      location.observationCount,
      location.visitCount,
      displayValue(location.totalDwellSeconds, formatDuration),
      displayValue(location.averageVisitDurationSeconds, formatDuration),
      formatTimestamp(location.lastSeen),
    ]);
    renderTable(
      'statisticsFrequentLocations',
      ['#', 'Location centre', 'Observations', 'Visits', 'Total dwell', 'Avg visit', 'Last seen'],
      rows,
      locations.length ? insufficientText : 'No repeated-location clusters detected for these filters.',
    );
  }

  function renderOverview(data) {
    const movement = data.calculated.movement;
    const activity = data.calculated.activity;
    const geography = data.calculated.geography;
    const hasIntervals = movement.speedSampleCount > 0;
    renderStatCards('statisticsOverviewStats', [
      { label: 'Average Speed', value: displayValue(movement.averageSpeedKmh, (value) => `${value.toFixed(2)} km/h`) },
      { label: 'Maximum Speed', value: displayValue(movement.maximumSpeedKmh, (value) => `${value.toFixed(2)} km/h`) },
      { label: 'Total Distance', value: formatKm(movement.totalDistanceKm) },
      { label: 'Active Time', value: hasIntervals ? formatHoursMinutes(activity.activeTimeSeconds) : insufficientText },
      { label: 'Movement Ratio', value: hasIntervals ? formatPercent(activity.movementRatioPercent) : insufficientText },
      { label: 'Home Range — 100% MCP', value: formatKm2(geography.homeRange.mcp100Km2) },
      { label: 'Core Home Range — 50% KDE', value: formatKm2(geography.homeRange.coreHomeRange50KdeKm2) },
      { label: 'Frequent Locations', value: geography.frequentlyVisitedLocations.length ? String(geography.frequentlyVisitedLocations.length) : '0' },
    ]);
  }

  function getHeatmapMetric() {
    const activeChip = document.querySelector('#statisticsHeatmapMetricChips .gps-chip.active');
    return activeChip?.dataset.metric === 'time' ? 'time' : 'count';
  }

  function drawHeatmapGraph() {
    const canvas = byId('statisticsHeatmapCanvas');
    if (!canvas) return;
    const empty = byId('statisticsHeatmapGraphEmpty');
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    const heatmap = currentStatistics?.calculated?.geography?.heatmap;
    const cells = heatmap?.cells || [];
    if (!cells.length) {
      if (empty) empty.hidden = false;
      return;
    }
    const metric = getHeatmapMetric();
    const valueOf = (cell) => metric === 'time' ? Number(cell.timeSeconds) || 0 : Number(cell.observationCount) || 0;
    const maximum = Math.max(...cells.map(valueOf), 0);
    if (!(maximum > 0)) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    cells.forEach((cell) => {
      const [[south, west], [north, east]] = cell.bounds;
      minLat = Math.min(minLat, south);
      maxLat = Math.max(maxLat, north);
      minLon = Math.min(minLon, west);
      maxLon = Math.max(maxLon, east);
    });
    const latSpan = Math.max(maxLat - minLat, 0.001);
    const lonSpan = Math.max(maxLon - minLon, 0.001);
    const padLat = latSpan * 0.18;
    const padLon = lonSpan * 0.18;
    const plotLeft = 64;
    const plotRight = width - 154;
    const plotTop = 64;
    const plotBottom = height - 42;
    const xOf = (longitude) => plotLeft + ((longitude - (minLon - padLon)) / (lonSpan + padLon * 2)) * (plotRight - plotLeft);
    const yOf = (latitude) => plotBottom - ((latitude - (minLat - padLat)) / (latSpan + padLat * 2)) * (plotBottom - plotTop);

    ctx.fillStyle = '#f7faf8';
    ctx.fillRect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
    ctx.strokeStyle = '#e2ebe6';
    ctx.lineWidth = 1;
    for (let step = 1; step < 4; step += 1) {
      const y = plotTop + ((plotBottom - plotTop) * step) / 4;
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
      const x = plotLeft + ((plotRight - plotLeft) * step) / 4;
      ctx.beginPath();
      ctx.moveTo(x, plotTop);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
    }
    ctx.strokeStyle = '#cfdcd5';
    ctx.strokeRect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);

    const orderedCells = cells.slice().sort((left, right) => valueOf(left) - valueOf(right));
    orderedCells.forEach((cell) => {
      const [[south, west], [north, east]] = cell.bounds;
      const x1 = xOf(west);
      const x2 = xOf(east);
      const y1 = yOf(north);
      const y2 = yOf(south);
      const intensity = valueOf(cell) / maximum;
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = heatColor(intensity);
      ctx.fillRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
    });

    const labelCells = cells.slice().sort((left, right) => valueOf(right) - valueOf(left)).slice(0, 10);
    labelCells.forEach((cell) => {
      const x = xOf(cell.centroid.longitude);
      const y = yOf(cell.centroid.latitude);
      const lineOne = `${cell.observationCount} obs`;
      const lineTwo = `${Number(cell.timeMinutes).toFixed(1)} min`;
      ctx.font = '600 11px Inter, sans-serif';
      const textWidth = Math.max(ctx.measureText(lineOne).width, ctx.measureText(lineTwo).width) + 10;
      const boxX = Math.min(Math.max(x - textWidth / 2, plotLeft + 3), plotRight - textWidth - 3);
      const boxY = Math.min(Math.max(y - 17, plotTop + 3), plotBottom - 29);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fillRect(boxX, boxY, textWidth, 27);
      ctx.strokeStyle = 'rgba(39, 128, 68, 0.25)';
      ctx.strokeRect(boxX, boxY, textWidth, 27);
      ctx.fillStyle = '#20352b';
      ctx.textAlign = 'center';
      ctx.fillText(lineOne, boxX + textWidth / 2, boxY + 11);
      ctx.fillStyle = '#5b6f63';
      ctx.font = '10px Inter, sans-serif';
      ctx.fillText(lineTwo, boxX + textWidth / 2, boxY + 23);
      ctx.textAlign = 'left';
    });

    const clusters = currentStatistics.calculated.geography.frequentlyVisitedLocations || [];
    clusters.slice(0, 3).forEach((cluster) => {
      const x = xOf(cluster.center.longitude);
      const y = yOf(cluster.center.latitude);
      if (x < plotLeft || x > plotRight || y < plotTop || y > plotBottom) return;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = '#134e2a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    ctx.fillStyle = '#1d2c25';
    ctx.font = '700 20px Inter, sans-serif';
    ctx.fillText('GPS location heatmap', plotLeft, 32);
    ctx.fillStyle = '#63746a';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText(
      `${metric === 'time' ? 'Estimated time spent' : 'Observation count'} · ${cells.length} occupied cell(s) · grid ${heatmap.gridSizeKm} km`,
      plotLeft, 51,
    );
    ctx.fillStyle = '#63746a';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(`${maxLat.toFixed(5)}°`, 8, plotTop + 8);
    ctx.fillText(`${minLat.toFixed(5)}°`, 8, plotBottom);
    ctx.fillText(`${minLon.toFixed(5)}°`, plotLeft, plotBottom + 22);
    ctx.textAlign = 'right';
    ctx.fillText(`${maxLon.toFixed(5)}°`, plotRight, plotBottom + 22);
    ctx.textAlign = 'left';

    const legendX = plotRight + 26;
    const legendTop = plotTop;
    const legendHeight = plotBottom - plotTop;
    for (let step = 0; step < 80; step += 1) {
      ctx.fillStyle = heatColor(1 - step / 79);
      ctx.fillRect(legendX, legendTop + (legendHeight * step) / 80, 18, legendHeight / 80 + 1);
    }
    ctx.fillStyle = '#35483d';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillText('High', legendX + 24, legendTop + 10);
    ctx.fillText('Low', legendX + 24, plotBottom);
    ctx.fillStyle = '#63746a';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(metric === 'time' ? 'Time' : 'Count', legendX, legendTop - 8);
    ctx.fillText(`Max ${metric === 'time' ? `${(maximum / 60).toFixed(1)} min` : maximum}`, legendX - 12, plotBottom + 22);
  }

  function renderStatistics(data) {
    currentStatistics = data;
    const sufficient = data.dataStatus === 'sufficient';
    const insufficientBanner = byId('statisticsInsufficient');
    if (insufficientBanner) insufficientBanner.hidden = sufficient;
    const content = byId('statisticsContent');
    if (content) content.hidden = false;
    const filters = data.filters || {};
    const filterParts = [];
    if (filters.animalId) filterParts.push(`animal ${filters.animalId}`);
    if (filters.deviceId) filterParts.push(`device ${filters.deviceId}`);
    if (filters.from) filterParts.push(`from ${formatTimestamp(filters.from)}`);
    if (filters.to) filterParts.push(`to ${formatTimestamp(filters.to)}`);
    showStatus(`Calculated at ${formatTimestamp(data.generatedAt)} from ${data.raw.validFixCount} valid fix(es)` +
      `${filterParts.length ? ` · ${filterParts.join(' · ')}` : ''}. Statistics use recorded GPS telemetry only.`);
    renderRawSummary(data);
    renderOverview(data);
    renderMovement(data);
    renderSeries(data);
    renderActivity(data);
    renderGeography(data);
    drawHeatmapGraph();
  }

  async function loadStatistics() {
    showStatus('Calculating statistics from recorded GPS fixes…');
    const query = buildQueryString();
    try {
      const data = await dashboardApi.requestJson(`/api/gps/statistics${query ? `?${query}` : ''}`);
      renderStatistics(data);
    } catch (error) {
      console.error('GPS statistics request failed:', error);
      currentStatistics = null;
      const content = byId('statisticsContent');
      if (content) content.hidden = true;
      const insufficientBanner = byId('statisticsInsufficient');
      if (insufficientBanner) insufficientBanner.hidden = true;
      showStatus(error.message || 'Unable to calculate GPS statistics.');
      dashboardApi.showToast(error.message || 'Unable to calculate GPS statistics.', 'warning');
    }
  }

  function populateTargetOptions() {
    const select = byId('statisticsTargetSelect');
    if (!select) return;
    const currentValue = select.value;
    const animals = new Map();
    const knownAnimals = dashboardApi.getAnimals ? dashboardApi.getAnimals() : [];
    const knownDevices = dashboardApi.getDevices ? dashboardApi.getDevices() : [];
    knownAnimals.forEach((animal) => animals.set(animal.animalId, animal));
    knownDevices.forEach((device) => {
      if (device.animalId && !animals.has(device.animalId)) {
        animals.set(device.animalId, {
          animalId: device.animalId,
          animalName: device.animalName,
          species: device.species,
        });
      }
    });
    select.replaceChildren(new Option('All animals & devices', ''));
    if (animals.size) {
      const animalGroup = document.createElement('optgroup');
      animalGroup.label = 'Animals';
      [...animals.values()]
        .sort((left, right) => (left.animalName || '').localeCompare(right.animalName || ''))
        .forEach((animal) => {
          const label = `${animal.animalName || animal.animalId} · ${animal.animalId}` +
            (animal.species ? ` (${animal.species})` : '');
          animalGroup.appendChild(new Option(label, `animal:${animal.animalId}`));
        });
      select.appendChild(animalGroup);
    }
    if (knownDevices.length) {
      const deviceGroup = document.createElement('optgroup');
      deviceGroup.label = 'Devices';
      knownDevices
        .slice()
        .sort((left, right) => String(left.deviceId).localeCompare(String(right.deviceId)))
        .forEach((device) => {
          const owner = device.animalId ? `${device.animalName || device.animalId} · ${device.animalId}` : 'Unassigned';
          deviceGroup.appendChild(new Option(`${device.deviceId} · ${owner}`, `device:${device.deviceId}`));
        });
      select.appendChild(deviceGroup);
    }
    const validValues = new Set([...select.options].map((option) => option.value));
    select.value = validValues.has(currentValue) ? currentValue : '';
  }

  function heatColor(value) {
    const stops = [
      [0, [43, 131, 186]],
      [0.3, [171, 221, 164]],
      [0.55, [255, 255, 191]],
      [0.78, [253, 174, 97]],
      [1, [215, 25, 28]],
    ];
    const clamped = Math.min(1, Math.max(0, value));
    for (let index = 1; index < stops.length; index += 1) {
      if (clamped <= stops[index][0]) {
        const [previousStop, previousColor] = stops[index - 1];
        const [currentStop, currentColor] = stops[index];
        const ratio = (clamped - previousStop) / (currentStop - previousStop || 1);
        const rgb = previousColor.map((channel, channelIndex) =>
          Math.round(channel + (currentColor[channelIndex] - channel) * ratio));
        return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      }
    }
    return 'rgb(215, 25, 28)';
  }

  function clearHeatmapOverlay() {
    const fullMap = dashboardApi.getFullMap ? dashboardApi.getFullMap() : null;
    if (heatmapLayer && fullMap) fullMap.removeLayer(heatmapLayer);
    heatmapLayer = null;
    const legend = byId('gpsMapFullLegend');
    if (legend) legend.hidden = true;
    const clearButton = byId('clearHeatmapMapBtn');
    if (clearButton) clearButton.hidden = true;
  }

  function renderHeatmapOnMap() {
    const fullMap = dashboardApi.getFullMap ? dashboardApi.getFullMap() : null;
    if (!window.L || !fullMap) {
      dashboardApi.showToast('Live map is unavailable for the heatmap overlay.', 'warning');
      return;
    }
    if (!currentStatistics) {
      dashboardApi.showToast(insufficientText, 'info');
      return;
    }
    const heatmap = currentStatistics.calculated.geography.heatmap;
    const cells = heatmap.cells || [];
    if (!cells.length) {
      dashboardApi.showToast(insufficientText, 'info');
      return;
    }
    const metric = getHeatmapMetric();
    const values = cells.map((cell) => metric === 'time' ? cell.timeSeconds : cell.observationCount);
    const maximum = Math.max(...values, 0);
    if (!(maximum > 0)) {
      dashboardApi.showToast(insufficientText, 'info');
      return;
    }
    clearHeatmapOverlay();
    heatmapLayer = L.layerGroup().addTo(fullMap);
    cells.forEach((cell) => {
      const value = metric === 'time' ? cell.timeSeconds : cell.observationCount;
      const intensity = value / maximum;
      const color = heatColor(intensity);
      const popupHtml =
        `<strong>GPS heatmap cell</strong><br>` +
        `Observations: ${cell.observationCount}<br>` +
        `Estimated time: ${Number(cell.timeMinutes).toFixed(2)} min<br>` +
        `Centre: ${cell.centroid.latitude.toFixed(6)}, ${cell.centroid.longitude.toFixed(6)}`;
      const rectangle = L.rectangle(cell.bounds, {
        color,
        weight: 1,
        fillColor: color,
        fillOpacity: 0.32 + intensity * 0.5,
      });
      rectangle.bindPopup(popupHtml);
      heatmapLayer.addLayer(rectangle);
      const marker = L.circleMarker(
        [cell.centroid.latitude, cell.centroid.longitude],
        {
          radius: 5 + intensity * 9,
          color: '#ffffff',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        },
      );
      marker.bindTooltip(
        `${metric === 'time' ? `${Number(cell.timeMinutes).toFixed(1)} min` : `${cell.observationCount} obs`} · ` +
        `${cell.centroid.latitude.toFixed(5)}, ${cell.centroid.longitude.toFixed(5)}`,
      );
      marker.bindPopup(popupHtml);
      heatmapLayer.addLayer(marker);
    });
    fullMap.invalidateSize();
    fullMap.fitBounds(heatmapLayer.getBounds(), { padding: [40, 40], maxZoom: 18 });
    const legend = byId('gpsMapFullLegend');
    if (legend) legend.hidden = false;
    const legendMode = byId('gpsHeatmapLegendMode');
    if (legendMode) legendMode.textContent = metric === 'time' ? 'Estimated time spent' : 'Observation count';
    const clearButton = byId('clearHeatmapMapBtn');
    if (clearButton) clearButton.hidden = false;
  }

  function showHeatmapOnMap() {
    dashboardApi.showMapPage();
    window.setTimeout(renderHeatmapOnMap, 120);
  }

  function showPanel(panelName) {
    document.querySelectorAll('#statisticsSectionChips .gps-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.panel === panelName);
    });
    document.querySelectorAll('.gps-stats-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.statsPanel === panelName);
    });
    if (panelName === 'overview') drawHeatmapGraph();
  }

  function downloadStatisticsPdf() {
    const data = currentStatistics;
    if (!data) {
      dashboardApi.showToast(insufficientText, 'info');
      return;
    }
    const JsPdfConstructor = window.jspdf?.jsPDF;
    if (!JsPdfConstructor) {
      dashboardApi.showToast('PDF library is unavailable. Opening print view instead.', 'warning');
      window.print();
      return;
    }
    const doc = new JsPdfConstructor({ unit: 'mm', format: 'a4' });
    const margin = 14;
    const contentWidth = 182;
    const pageBottom = 282;
    let y = 16;
    const ensureSpace = (needed) => {
      if (y + needed > pageBottom) {
        doc.addPage();
        y = 16;
      }
    };
    const addTitle = (text) => {
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(24, 53, 43);
      doc.text(text, margin, y);
      y += 7;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(35, 50, 43);
    };
    const addSection = (title) => {
      ensureSpace(12);
      y += 3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(24, 53, 43);
      doc.text(title, margin, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(35, 50, 43);
    };
    const addLine = (text) => {
      const lines = doc.splitTextToSize(String(text), contentWidth);
      ensureSpace(lines.length * 4.3 + 1);
      doc.text(lines, margin, y);
      y += lines.length * 4.3;
    };
    const addKeyValue = (label, value) => addLine(`${label}: ${value}`);
    const addTable = (headers, rows) => {
      if (!rows.length) {
        addLine(insufficientText);
        return;
      }
      doc.setFont('helvetica', 'bold');
      addLine(headers.join('  |  '));
      doc.setFont('helvetica', 'normal');
      rows.forEach((row) => addLine(row.join('  |  ')));
    };
    const num = (value, digits = 2, suffix = '') =>
      value === null || value === undefined || !Number.isFinite(value)
        ? insufficientText
        : `${Number(value).toFixed(digits)}${suffix}`;
    const km = (value, digits = 3) => num(value, digits, ' km');
    const km2 = (value) => num(value, 4, ' km2');
    const pct = (value) => num(value, 2, '%');
    const duration = (seconds) => {
      if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return insufficientText;
      if (seconds < 60) return `${Math.round(seconds)} s`;
      const totalMinutes = Math.floor(seconds / 60);
      return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
    };

    const movement = data.calculated.movement;
    const activity = data.calculated.activity;
    const geography = data.calculated.geography;
    const homeRange = geography.homeRange;
    const elevation = geography.elevation;
    const filters = data.filters || {};
    const targetOption = byId('statisticsTargetSelect')?.selectedOptions?.[0]?.textContent || 'All animals & devices';
    const rangeLabel = byId('statisticsRangeChips')
      ?.querySelector('.gps-chip.active')?.textContent || 'All time';

    addTitle('WIS GPS Statistical Report');
    addLine(`Generated: ${formatTimestamp(data.generatedAt)}`);
    addLine(`Selection: ${targetOption}`);
    addLine(`Date range: ${rangeLabel}${filters.from || filters.to ? ` (${formatTimestamp(filters.from)} to ${formatTimestamp(filters.to)})` : ''}`);
    addLine(`Data status: ${data.dataStatus === 'sufficient' ? 'Sufficient GPS data' : insufficientText}`);

    addSection('Raw GPS record summary');
    addKeyValue('Total GPS records', data.raw.totalRecords);
    addKeyValue('Valid fixes used', data.raw.validFixCount);
    addKeyValue('First valid fix', formatTimestamp(data.raw.firstValidFix?.lastSeen));
    addKeyValue('Last valid fix', formatTimestamp(data.raw.lastValidFix?.lastSeen));
    addKeyValue('Elapsed time', duration(data.raw.elapsedSeconds));
    addKeyValue('Reported speed average (raw)', `${num(data.raw.attributes.reportedSpeedMps.average)} m/s`);
    addKeyValue('Accuracy average (raw)', `${num(data.raw.attributes.accuracyMeters.average)} m`);
    addKeyValue('Altitude average (raw)', `${num(data.raw.attributes.altitudeMeters.average)} m`);
    addLine(`Excluded: simulated offsets ${data.raw.excluded.simulatedOffset}, missing coordinates ${data.raw.excluded.missingCoordinates}, ` +
      `invalid timestamps ${data.raw.excluded.invalidTimestamps}, inaccurate readings ${data.raw.excluded.inaccurateReadings}, ` +
      `duplicates ${data.raw.excluded.duplicateTimestamps}, outlier fixes ${data.raw.excluded.outlierFixes}, ` +
      `outlier intervals ${data.raw.outlierIntervalCount}, long gaps ${data.raw.gapIntervalCount}.`);

    addSection('Key indicators');
    const hasIntervals = movement.speedSampleCount > 0;
    addKeyValue('Average speed', `${num(movement.averageSpeedKmh)} km/h`);
    addKeyValue('Maximum speed', `${num(movement.maximumSpeedKmh)} km/h`);
    addKeyValue('Total distance', km(movement.totalDistanceKm));
    addKeyValue('Active time', hasIntervals ? duration(activity.activeTimeSeconds) : insufficientText);
    addKeyValue('Movement ratio', hasIntervals ? pct(activity.movementRatioPercent) : insufficientText);
    addKeyValue('Home range 100% MCP', km2(homeRange.mcp100Km2));
    addKeyValue('Core home range 50% KDE', km2(homeRange.coreHomeRange50KdeKm2));
    addKeyValue('Frequent locations', geography.frequentlyVisitedLocations.length);

    addSection('GPS location heatmap graph');
    const heatmapCanvas = byId('statisticsHeatmapCanvas');
    if (heatmapCanvas && heatmapCanvas.width) {
      const imageData = heatmapCanvas.toDataURL('image/png');
      const ratio = heatmapCanvas.height / heatmapCanvas.width;
      const imageHeight = Math.min(contentWidth * ratio, 78);
      ensureSpace(imageHeight + 6);
      doc.addImage(imageData, 'PNG', margin, y, contentWidth, imageHeight);
      y += imageHeight + 5;
    }
    addTable(
      ['#', 'Cell centre', 'Observations', 'Estimated time'],
      (geography.heatmap.cells || []).slice(0, 12).map((cell, index) => [
        index + 1,
        `${cell.centroid.latitude.toFixed(5)}, ${cell.centroid.longitude.toFixed(5)}`,
        cell.observationCount,
        `${Number(cell.timeMinutes).toFixed(1)} min`,
      ]),
    );

    addSection('Movement statistics');
    addKeyValue('Average speed (total distance / total elapsed time)', `${num(movement.averageSpeedKmh)} km/h`);
    addKeyValue('Maximum / Minimum / Median interval speed', `${num(movement.maximumSpeedKmh)} / ${num(movement.minimumSpeedKmh)} / ${num(movement.medianSpeedKmh)} km/h`);
    addKeyValue('Total distance', km(movement.totalDistanceKm));
    addKeyValue('Displacement', km(movement.displacementKm));
    addKeyValue('Path efficiency', pct(movement.pathEfficiencyPercent));
    addKeyValue('Speed standard deviation', `${num(movement.speedStandardDeviationKmh, 3)} km/h`);
    addKeyValue('Speed variance', `${num(movement.speedVarianceKmh2, 3)} (km/h)2`);
    addKeyValue('Average acceleration', `${num(movement.acceleration.averageMps2, 4)} m/s2`);
    addKeyValue('Average absolute turning angle', `${num(movement.turningAngle.averageAbsoluteDegrees)} deg`);
    addKeyValue('Direction consistency', `${num(movement.directionConsistency.index, 3)} (${num(movement.directionConsistency.percent)}%)`);

    addSection('Distance and speed by period');
    addLine('Daily:');
    addTable(['Period', 'Distance (km)', 'Avg speed (km/h)', 'Observed time', 'Fixes'],
      (data.series.daily || []).map((bucket) => [
        bucket.period, num(bucket.distanceKm, 3), num(bucket.averageSpeedKmh), duration(bucket.observedSeconds), bucket.fixCount,
      ]));
    addLine('Weekly:');
    addTable(['Period', 'Distance (km)', 'Avg speed (km/h)', 'Observed time', 'Fixes'],
      (data.series.weekly || []).map((bucket) => [
        bucket.period, num(bucket.distanceKm, 3), num(bucket.averageSpeedKmh), duration(bucket.observedSeconds), bucket.fixCount,
      ]));
    addLine('Monthly:');
    addTable(['Period', 'Distance (km)', 'Avg speed (km/h)', 'Observed time', 'Fixes'],
      (data.series.monthly || []).map((bucket) => [
        bucket.period, num(bucket.distanceKm, 3), num(bucket.averageSpeedKmh), duration(bucket.observedSeconds), bucket.fixCount,
      ]));

    addSection('Activity statistics');
    addKeyValue('Active time (above threshold)', hasIntervals ? duration(activity.activeTimeSeconds) : insufficientText);
    addKeyValue('Inactive time (at or below threshold)', hasIntervals ? duration(activity.inactiveTimeSeconds) : insufficientText);
    addKeyValue('Movement ratio', hasIntervals ? pct(activity.movementRatioPercent) : insufficientText);
    addKeyValue('Movement threshold', `${activity.speedThresholdKmh} km/h`);
    addKeyValue('Stop count (minimum duration)', `${activity.stopCount} stops (>= ${activity.minimumStopDurationSeconds / 60} min)`);
    addKeyValue('Average / Maximum stop duration', `${duration(activity.averageStopDurationSeconds)} / ${duration(activity.maximumStopDurationSeconds)}`);
    addKeyValue('Movement episodes / average duration', `${activity.movementEpisodeCount} / ${duration(activity.averageMovementEpisodeDurationSeconds)}`);
    addLine(activity.note);

    addSection('Geographical and habitat statistics');
    addKeyValue('Projected CRS', geography.projection.crs);
    addKeyValue('Home range 100% MCP', km2(homeRange.mcp100Km2));
    addKeyValue('Home range 95% MCP', km2(homeRange.mcp95Km2));
    addKeyValue('Core home range 50% KDE', km2(homeRange.coreHomeRange50KdeKm2));
    addKeyValue('Heatmap cells / grid size', `${geography.heatmap.cellCount} / ${geography.heatmap.gridSizeKm} km`);
    addKeyValue('Frequent locations', geography.frequentlyVisitedLocations.length);
    addKeyValue('Elevation average / min / max', `${num(elevation.averageMeters)} / ${num(elevation.minimumMeters)} / ${num(elevation.maximumMeters)} m`);
    addKeyValue('Elevation gain / loss', `${num(elevation.totalGainMeters)} / ${num(elevation.totalLossMeters)} m`);
    addTable(
      ['#', 'Frequent location', 'Observations', 'Visits', 'Total dwell'],
      (geography.frequentlyVisitedLocations || []).map((location) => [
        location.rank,
        `${location.center.latitude.toFixed(5)}, ${location.center.longitude.toFixed(5)}`,
        location.observationCount,
        location.visitCount,
        duration(location.totalDwellSeconds),
      ]),
    );

    const safeTarget = String(targetOption).replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'all';
    doc.save(`wis-gps-statistics-${safeTarget}-${new Date().toISOString().slice(0, 10)}.pdf`);
    dashboardApi.showToast('PDF report downloaded.', 'success');
  }

  function ensureInitialized() {
    if (initialized) return;
    initialized = true;
    populateTargetOptions();
    byId('statisticsRefreshBtn')?.addEventListener('click', () => {
      populateTargetOptions();
      loadStatistics();
    });
    byId('downloadStatisticsPdfBtn')?.addEventListener('click', downloadStatisticsPdf);
    byId('statisticsTargetSelect')?.addEventListener('change', loadStatistics);
    byId('statisticsRangeChips')?.addEventListener('click', (event) => {
      const chip = event.target.closest('.gps-chip[data-range]');
      if (!chip) return;
      activeRange = chip.dataset.range || 'all';
      document.querySelectorAll('#statisticsRangeChips .gps-chip').forEach((item) => {
        item.classList.toggle('active', item === chip);
      });
      loadStatistics();
    });
    byId('statisticsSectionChips')?.addEventListener('click', (event) => {
      const chip = event.target.closest('.gps-chip[data-panel]');
      if (chip) showPanel(chip.dataset.panel);
    });
    byId('statisticsShowHeatmapBtn')?.addEventListener('click', showHeatmapOnMap);
    byId('statisticsClearHeatmapBtn')?.addEventListener('click', clearHeatmapOverlay);
    byId('clearHeatmapMapBtn')?.addEventListener('click', clearHeatmapOverlay);
    byId('statisticsHeatmapMetricChips')?.addEventListener('click', (event) => {
      const chip = event.target.closest('.gps-chip[data-metric]');
      if (!chip) return;
      document.querySelectorAll('#statisticsHeatmapMetricChips .gps-chip').forEach((item) => {
        item.classList.toggle('active', item === chip);
      });
      drawHeatmapGraph();
      if (heatmapLayer) renderHeatmapOnMap();
    });
    loadStatistics();
  }

  document.querySelector('.nav-item[data-page="statistics"]')?.addEventListener('click', ensureInitialized);
  populateTargetOptions();
})();
