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
  let geofences = [];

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
    const animalId = byId('statisticsAnimalSelect')?.value;
    if (animalId) params.set('animalId', animalId);
    const fromValue = byId('statisticsFrom')?.value;
    if (fromValue) params.set('from', new Date(`${fromValue}T00:00:00`).toISOString());
    const toValue = byId('statisticsTo')?.value;
    if (toValue) params.set('to', new Date(`${toValue}T23:59:59.999`).toISOString());
    const numberFields = [
      ['statisticsSpeedThreshold', 'speedThresholdKmh'],
      ['statisticsMinStop', 'minStopMinutes'],
      ['statisticsAccuracy', 'accuracyMaxM'],
      ['statisticsMaxSpeed', 'maxSpeedKmh'],
      ['statisticsGridSize', 'gridSizeKm'],
    ];
    numberFields.forEach(([elementId, parameter]) => {
      const value = byId(elementId)?.value;
      if (value !== undefined && value !== '') params.set(parameter, value);
    });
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
    const crossings = geography.geofenceCrossings;
    renderStatCards('statisticsGeographyStats', [
      { label: 'Home Range — 100% MCP', value: formatKm2(homeRange.mcp100Km2), sub: `${homeRange.mcp100HullPointCount} hull points` },
      { label: 'Home Range — 95% MCP', value: formatKm2(homeRange.mcp95Km2), sub: `${homeRange.mcp95HullPointCount} hull points` },
      { label: 'Core Home Range — 50% KDE', value: formatKm2(homeRange.coreHomeRange50KdeKm2), sub: `Bandwidth ${displayValue(homeRange.kdeBandwidthKm, (value) => `${value.toFixed(3)} km`)}` },
      { label: 'Heatmap Grid Cells', value: geography.heatmap.cellCount ? String(geography.heatmap.cellCount) : insufficientText, sub: `${geography.heatmap.gridSizeKm} km grid` },
      { label: 'Frequent Locations', value: geography.frequentlyVisitedLocations.length ? String(geography.frequentlyVisitedLocations.length) : '0', sub: 'Repeated-location clusters' },
      { label: 'Geofence Entries / Exits', value: crossings.geofenceCount ? `${crossings.entryCount} / ${crossings.exitCount}` : 'No geofences', sub: `${crossings.geofenceCount} boundaries` },
    ]);
    const projectionNote = byId('statisticsProjectionNote');
    if (projectionNote) {
      projectionNote.textContent = `Projected CRS: ${geography.projection.crs}. ${homeRange.method}. ` +
        `KDE grid: ${homeRange.kdeGridSize || '—'} × ${homeRange.kdeGridSize || '—'}.`;
    }
    renderElevation(elevation);
    renderHeatmapTable(geography.heatmap);
    renderFrequentLocations(geography.frequentlyVisitedLocations);
    renderGeofenceCrossings(crossings);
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
      summary.textContent = heatmap.cells.length
        ? `${heatmap.cellCount} occupied cells at ${heatmap.gridSizeKm} km grid resolution. Time-weighted values estimate dwell time by splitting each valid interval between its start and end cells.`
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

  function renderGeofenceCrossings(crossings) {
    const summary = byId('statisticsGeofenceSummary');
    if (summary) {
      summary.textContent = crossings.geofenceCount
        ? `${crossings.geofenceCount} geofence(s) evaluated: ${crossings.entryCount} entries, ${crossings.exitCount} exits.`
        : 'No geofences defined. Add a predefined boundary above to count entries and exits.';
    }
    const rows = (crossings.crossings || []).map((crossing) => [
      formatTimestamp(crossing.timestamp),
      crossing.geofenceName,
      crossing.type,
      crossing.animalId || '—',
      crossing.deviceId,
      formatCoordinates(crossing.latitude, crossing.longitude),
    ]);
    renderTable(
      'statisticsGeofenceCrossings',
      ['Timestamp', 'Geofence', 'Type', 'Animal ID', 'Device ID', 'Location'],
      rows,
      crossings.geofenceCount ? 'No geofence crossings recorded for these filters.' : 'No geofences defined.',
    );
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
    if (filters.from) filterParts.push(`from ${formatTimestamp(filters.from)}`);
    if (filters.to) filterParts.push(`to ${formatTimestamp(filters.to)}`);
    showStatus(`Calculated at ${formatTimestamp(data.generatedAt)} from ${data.raw.validFixCount} valid fix(es)` +
      `${filterParts.length ? ` · ${filterParts.join(' · ')}` : ''}. Statistics use recorded GPS telemetry only.`);
    renderRawSummary(data);
    renderMovement(data);
    renderSeries(data);
    renderActivity(data);
    renderGeography(data);
    renderGeofenceList();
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

  function populateAnimalOptions() {
    const select = byId('statisticsAnimalSelect');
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
    select.replaceChildren(new Option('All animals', ''));
    [...animals.values()]
      .sort((left, right) => (left.animalName || '').localeCompare(right.animalName || ''))
      .forEach((animal) => {
        const label = `${animal.animalName || animal.animalId} · ${animal.animalId}` +
          (animal.species ? ` (${animal.species})` : '');
        select.add(new Option(label, animal.animalId));
      });
    select.value = animals.has(currentValue) ? currentValue : '';
  }

  function renderGeofenceList() {
    const container = byId('geofenceList');
    if (!container) return;
    clearElement(container);
    if (!geofences.length) {
      container.appendChild(element('span', 'gps-stats-note', 'No geofences saved yet.'));
      return;
    }
    geofences.forEach((geofence) => {
      const row = element('div', 'gps-geofence-row');
      const summary = geofence.type === 'circle'
        ? `${geofence.name} · ${geofence.geofenceId} · circle ${formatCoordinates(geofence.center.latitude, geofence.center.longitude)} r=${geofence.radiusKm} km`
        : `${geofence.name} · ${geofence.geofenceId} · polygon (${geofence.vertices.length} vertices)`;
      row.appendChild(element('span', '', summary));
      const button = element('button', 'filter-btn danger', 'Delete');
      button.type = 'button';
      button.dataset.geofenceDelete = geofence.geofenceId;
      row.appendChild(button);
      container.appendChild(row);
    });
  }

  async function refreshGeofences() {
    try {
      const result = await dashboardApi.requestJson('/api/gps/geofences');
      geofences = Array.isArray(result.items) ? result.items : [];
      renderGeofenceList();
    } catch (error) {
      console.error('Geofence list failed:', error);
      geofences = [];
      renderGeofenceList();
    }
  }

  function updateGeofenceFormFields() {
    const type = byId('geofenceTypeSelect')?.value || 'circle';
    const isCircle = type === 'circle';
    const latInput = byId('geofenceLatInput');
    const lonInput = byId('geofenceLonInput');
    const radiusInput = byId('geofenceRadiusInput');
    const verticesInput = byId('geofenceVerticesInput');
    if (radiusInput) {
      radiusInput.hidden = !isCircle;
      radiusInput.required = isCircle;
    }
    if (verticesInput) {
      verticesInput.hidden = isCircle;
      verticesInput.required = !isCircle;
    }
    if (latInput) {
      latInput.hidden = !isCircle;
      latInput.required = isCircle;
    }
    if (lonInput) {
      lonInput.hidden = !isCircle;
      lonInput.required = isCircle;
    }
  }

  function parsePolygonVertices() {
    const raw = byId('geofenceVerticesInput')?.value || '';
    const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
    const vertices = parts.map((part) => {
      const [latitudeText, longitudeText] = part.split(',').map((value) => value.trim());
      return { latitude: Number(latitudeText), longitude: Number(longitudeText) };
    });
    if (vertices.length < 3 || vertices.some((vertex) =>
      !Number.isFinite(vertex.latitude) || !Number.isFinite(vertex.longitude))) {
      throw new Error('Enter at least three polygon vertices as lat,lon; lat,lon; lat,lon');
    }
    return vertices;
  }

  async function saveGeofence(event) {
    event.preventDefault();
    const geofenceId = byId('geofenceIdInput').value.trim();
    const name = byId('geofenceNameInput').value.trim();
    const type = byId('geofenceTypeSelect').value;
    const payload = { name, type };
    try {
      if (type === 'circle') {
        payload.center = {
          latitude: Number(byId('geofenceLatInput').value),
          longitude: Number(byId('geofenceLonInput').value),
        };
        payload.radiusKm = Number(byId('geofenceRadiusInput').value);
      } else {
        payload.vertices = parsePolygonVertices();
      }
      await dashboardApi.requestJson(`/api/gps/geofences/${encodeURIComponent(geofenceId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      dashboardApi.showToast(`Geofence ${geofenceId} saved.`, 'success');
      byId('geofenceForm').reset();
      updateGeofenceFormFields();
      await refreshGeofences();
      await loadStatistics();
    } catch (error) {
      console.error('Geofence save failed:', error);
      dashboardApi.showToast(error.message || 'Unable to save geofence.', 'warning');
    }
  }

  async function deleteGeofence(geofenceId) {
    if (!window.confirm(`Delete geofence ${geofenceId}?`)) return;
    try {
      await dashboardApi.requestJson(`/api/gps/geofences/${encodeURIComponent(geofenceId)}`, { method: 'DELETE' });
      dashboardApi.showToast(`Geofence ${geofenceId} deleted.`, 'success');
      await refreshGeofences();
      await loadStatistics();
    } catch (error) {
      console.error('Geofence delete failed:', error);
      dashboardApi.showToast(error.message || 'Unable to delete geofence.', 'warning');
    }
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
    const metric = byId('statisticsHeatmapMetric')?.value === 'time' ? 'time' : 'count';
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
      const rectangle = L.rectangle(cell.bounds, {
        color,
        weight: 1,
        fillColor: color,
        fillOpacity: 0.18 + intensity * 0.55,
      });
      rectangle.bindPopup(
        `<strong>GPS heatmap cell</strong><br>` +
        `Observations: ${cell.observationCount}<br>` +
        `Estimated time: ${Number(cell.timeMinutes).toFixed(2)} min<br>` +
        `Centre: ${cell.centroid.latitude.toFixed(6)}, ${cell.centroid.longitude.toFixed(6)}`,
      );
      heatmapLayer.addLayer(rectangle);
    });
    fullMap.invalidateSize();
    fullMap.fitBounds(heatmapLayer.getBounds(), { padding: [30, 30], maxZoom: 17 });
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

  function ensureInitialized() {
    if (initialized) return;
    initialized = true;
    populateAnimalOptions();
    refreshGeofences();
    const form = byId('statisticsFilterForm');
    if (form) form.addEventListener('submit', (event) => {
      event.preventDefault();
      loadStatistics();
    });
    byId('statisticsRefreshBtn')?.addEventListener('click', () => {
      populateAnimalOptions();
      loadStatistics();
    });
    byId('statisticsAnimalSelect')?.addEventListener('change', loadStatistics);
    byId('statisticsShowHeatmapBtn')?.addEventListener('click', showHeatmapOnMap);
    byId('statisticsClearHeatmapBtn')?.addEventListener('click', clearHeatmapOverlay);
    byId('clearHeatmapMapBtn')?.addEventListener('click', clearHeatmapOverlay);
    byId('statisticsHeatmapMetric')?.addEventListener('change', () => {
      if (heatmapLayer) renderHeatmapOnMap();
    });
    byId('geofenceTypeSelect')?.addEventListener('change', updateGeofenceFormFields);
    byId('geofenceForm')?.addEventListener('submit', saveGeofence);
    byId('geofenceList')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-geofence-delete]');
      if (button) deleteGeofence(button.dataset.geofenceDelete);
    });
    updateGeofenceFormFields();
    loadStatistics();
  }

  document.querySelector('.nav-item[data-page="statistics"]')?.addEventListener('click', ensureInitialized);
  populateAnimalOptions();
})();
