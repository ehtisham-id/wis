(() => {
  const refreshIntervalMs = 5_000;
  const latestFixWindowMs = 5 * 60_000;
  let devices = Array.isArray(window.WIS_INITIAL_STATE?.devices) ? window.WIS_INITIAL_STATE.devices : [];
  let animals = Array.isArray(window.WIS_INITIAL_STATE?.animals) ? window.WIS_INITIAL_STATE.animals : [];
  let map;
  let fullMap;
  let selectedDeviceId = null;
  let assignmentDeviceId = null;
  let assignmentMode = 'new';
  let currentAnimalId = '';
  let selectedImageData = '';
  let historyLayer = null;
  let fullHistoryLayer = null;
  let refreshInProgress = false;
  let apiConnected = false;
  const markers = new Map();
  const fullMarkers = new Map();

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    window.setTimeout(() => toast.remove(), 3500);
  }

  function setApiStatus(connected) {
    apiConnected = connected;
  }

  async function requestJson(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  }

  function formatTimestamp(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
  }

  function formatValue(value, suffix = '') {
    return value === null || value === undefined || value === '' ? '—' : `${value}${suffix}`;
  }

  function formatCoordinates(latitude, longitude) {
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
      : '—';
  }

  function isRecent(device) {
    const timestamp = Date.parse(device.lastSeen);
    return Number.isFinite(timestamp) && Date.now() - timestamp <= latestFixWindowMs;
  }

  function hasMapLocation(device) {
    return Number.isFinite(device.latitude) &&
      Number.isFinite(device.longitude);
  }

  function updateStats() {
    const liveSpeeds = devices
      .filter((device) => device.status === 'online' && device.isSimulatedOffset !== true)
      .map((device) => device.speed)
      .filter((speed) => Number.isFinite(speed) && speed >= 0);
    const averageLiveSpeed = liveSpeeds.length
      ? liveSpeeds.reduce((sum, speed) => sum + speed, 0) / liveSpeeds.length
      : null;
    document.getElementById('gpsDeviceCount').textContent = devices.length;
    document.getElementById('gpsRecentCount').textContent = devices.filter(isRecent).length;
    document.getElementById('gpsAssignedCount').textContent =
      new Set(devices.filter((device) => device.animalId).map((device) => device.animalId)).size;
    document.getElementById('gpsUnassignedCount').textContent = devices.filter((device) => !device.animalId).length;
    document.getElementById('gpsAverageSpeed').textContent =
      averageLiveSpeed === null ? '—' : `${averageLiveSpeed.toFixed(2)} m/s`;
    document.getElementById('reportDeviceCount').textContent = devices.length;
    document.getElementById('reportAnimalCount').textContent =
      new Set(devices.filter((device) => device.animalId).map((device) => device.animalId)).size;
    document.getElementById('reportOnlineCount').textContent = devices.filter((device) => device.status === 'online').length;
    document.getElementById('reportRecentCount').textContent = devices.filter(isRecent).length;
    document.getElementById('reportLowBatteryCount').textContent =
      devices.filter((device) => Number.isFinite(device.battery) && device.battery <= 20).length;
    document.getElementById('reportAverageSpeed').textContent =
      averageLiveSpeed === null ? '—' : `${averageLiveSpeed.toFixed(2)} m/s`;
    document.getElementById('reportMaximumSpeed').textContent =
      liveSpeeds.length ? `${Math.max(...liveSpeeds).toFixed(2)} m/s` : '—';
  }

  function renderAnimalTable() {
    const tbody = document.getElementById('animalsTableBody');
    tbody.replaceChildren();
    if (!animals.length) {
      const row = tbody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 11;
      cell.className = 'gps-table-empty';
      cell.textContent = 'Animal records appear after an animal is added through a GPS device.';
      return;
    }

    animals.forEach((animal) => {
      const row = tbody.insertRow();
      const photoCell = row.insertCell();
      if (animal.imageUrl) {
        const photo = document.createElement('img');
        photo.className = 'gps-animal-table-photo';
        photo.src = animal.imageUrl;
        photo.alt = `${animal.animalName || 'Animal'} image`;
        photo.onerror = () => photo.remove();
        photoCell.appendChild(photo);
      } else {
        photoCell.textContent = '—';
      }
      const linkedDevices = devices.filter((device) => device.animalId === animal.animalId);
      const lastSeen = linkedDevices
        .map((device) => device.lastSeen)
        .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
      [
        animal.animalId,
        animal.animalName,
        animal.species,
        animal.breed,
        animal.gender,
        formatValue(animal.age, ' years'),
        formatValue(animal.weight, ' kg'),
        linkedDevices.length ? linkedDevices.map((device) => device.deviceId).join(', ') : 'Unassigned',
        formatTimestamp(lastSeen),
      ].forEach((value) => {
        row.insertCell().textContent = formatValue(value);
      });
      const actionCell = row.insertCell();
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'filter-btn';
      editButton.dataset.action = 'edit-animal';
      editButton.dataset.animalId = animal.animalId;
      editButton.textContent = 'Edit';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'filter-btn danger';
      deleteButton.dataset.action = 'delete-animal';
      deleteButton.dataset.animalId = animal.animalId;
      deleteButton.textContent = 'Delete';
      actionCell.append(editButton, deleteButton);
    });
  }

  function renderSpeciesReport() {
    const container = document.getElementById('gpsSpeciesReport');
    const speciesCounts = new Map();
    animals.forEach((animal) => {
      const species = animal.species || 'Unspecified';
      speciesCounts.set(species, (speciesCounts.get(species) || 0) + 1);
    });
    container.replaceChildren();
    if (!speciesCounts.size) {
      container.textContent = 'No assigned animal records yet.';
      return;
    }
    [...speciesCounts.entries()].sort(([left], [right]) => left.localeCompare(right)).forEach(([species, count]) => {
      const row = document.createElement('div');
      row.className = 'gps-species-row';
      const label = document.createElement('span');
      label.textContent = species;
      const value = document.createElement('strong');
      value.textContent = count;
      row.append(label, value);
      container.appendChild(row);
    });
  }

  function renderHistoryDeviceOptions() {
    const select = document.getElementById('gpsHistoryDevice');
    const currentValue = select.value;
    select.replaceChildren(new Option('Select a GPS device', ''));
    devices.forEach((device) => {
      const label = device.animalId
        ? `${device.animalName} · ${device.deviceId}`
        : `${device.deviceId} · Unassigned`;
      select.add(new Option(label, device.deviceId));
    });
    select.value = devices.some((device) => device.deviceId === currentValue) ? currentValue : '';
  }

  function renderDeviceTable() {
    const tbody = document.getElementById('devicesTableBody');
    tbody.replaceChildren();
    if (!devices.length) {
      const row = tbody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 9;
      cell.className = 'gps-table-empty';
      cell.textContent = 'Waiting for telemetry from GPS devices.';
      return;
    }

    devices.forEach((device) => {
      const row = tbody.insertRow();
      row.dataset.deviceId = device.deviceId;
      const idCell = row.insertCell();
      const deviceId = document.createElement('strong');
      deviceId.textContent = device.deviceId;
      idCell.appendChild(deviceId);

      const animalCell = row.insertCell();
      animalCell.textContent = device.animalId
        ? `${device.animalName} · ${device.species}`
        : 'Unassigned';

      row.insertCell().textContent = device.type;

      const batteryCell = row.insertCell();
      batteryCell.className = 'gps-battery';
      batteryCell.textContent = `${device.battery}%`;
      const batteryBar = document.createElement('div');
      batteryBar.className = 'battery-bar';
      const batteryFill = document.createElement('div');
      batteryFill.className = 'battery-fill';
      batteryFill.style.width = `${device.battery}%`;
      batteryFill.style.background = device.battery > 30 ? '#4ade80' : '#f97316';
      batteryBar.appendChild(batteryFill);
      batteryCell.appendChild(batteryBar);

      row.insertCell().textContent = device.signal;

      row.insertCell().textContent =
        device.isSimulatedOffset === true ? '—' : formatValue(device.speed, ' m/s');

      const statusCell = row.insertCell();
      const status = document.createElement('span');
      status.className = `status-pill ${device.status === 'online' ? 'healthy' : 'neutral'}`;
      const dot = document.createElement('span');
      dot.className = 'dot';
      status.append(dot, document.createTextNode(device.status));
      statusCell.appendChild(status);

      row.insertCell().textContent = formatTimestamp(device.lastSeen);

      const actions = document.createElement('div');
      actions.className = 'gps-device-actions';
      const assignButton = document.createElement('button');
      assignButton.type = 'button';
      assignButton.className = 'filter-btn';
      assignButton.dataset.action = 'assign';
      assignButton.dataset.deviceId = device.deviceId;
      assignButton.textContent = device.animalId ? 'Edit Animal' : 'Assign Animal';
      const locateButton = document.createElement('button');
      locateButton.type = 'button';
      locateButton.className = 'filter-btn';
      locateButton.dataset.action = 'locate';
      locateButton.dataset.deviceId = device.deviceId;
      locateButton.textContent = 'Locate on Map';
      locateButton.disabled = !hasMapLocation(device);
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'filter-btn danger';
      deleteButton.dataset.action = 'delete-device';
      deleteButton.dataset.deviceId = device.deviceId;
      deleteButton.textContent = 'Delete Device';
      actions.append(assignButton, locateButton, deleteButton);
      row.insertCell().appendChild(actions);

      row.addEventListener('click', (event) => {
        if (event.target.closest('button')) return;
        selectDevice(device.deviceId);
      });
    });
  }

  function addDetailField(container, label, value) {
    const field = document.createElement('div');
    field.className = 'gps-detail-field';
    const title = document.createElement('span');
    title.textContent = label;
    const text = document.createElement('strong');
    text.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    field.append(title, text);
    container.appendChild(field);
  }

  function renderDeviceDetails(device) {
    const container = document.getElementById('gpsDeviceDetailBody');
    container.replaceChildren();
    if (!device) {
      container.className = 'gps-device-detail-empty';
      container.textContent = 'Select a GPS device to view its telemetry and animal assignment.';
      return;
    }
    container.className = '';

    const profile = document.createElement('div');
    profile.className = 'gps-animal-profile';
    if (device.imageUrl) {
      const photo = document.createElement('img');
      photo.className = 'gps-animal-photo';
      photo.src = device.imageUrl;
      photo.alt = device.animalName ? `${device.animalName} animal photo` : 'Animal photo';
      photo.onerror = () => photo.remove();
      profile.appendChild(photo);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'gps-animal-photo gps-animal-placeholder';
      placeholder.innerHTML = '<i class="fas fa-paw" aria-hidden="true"></i>';
      profile.appendChild(placeholder);
    }
    const title = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'gps-detail-name';
    name.textContent = device.animalId ? device.animalName : 'Unassigned';
    const subtitle = document.createElement('div');
    subtitle.className = 'gps-detail-subtitle';
    subtitle.textContent = device.animalId
      ? `${device.animalId} · ${device.species}`
      : device.deviceId;
    title.append(name, subtitle);
    profile.appendChild(title);
    container.appendChild(profile);

    const fields = document.createElement('div');
    fields.className = 'gps-detail-grid';
    [
      ['Device ID', device.deviceId],
      ['Device type', device.type],
      ['Battery', formatValue(device.battery, '%')],
      ['Signal', device.signal],
      ['Status', device.status],
      ['Last seen', formatTimestamp(device.lastSeen)],
      ['Latitude', formatValue(device.latitude)],
      ['Longitude', formatValue(device.longitude)],
      ['Accuracy', formatValue(device.accuracy, ' m')],
      ['Altitude', formatValue(device.altitude, ' m')],
      ['Speed', formatValue(device.speed, ' m/s')],
      ['Heading', formatValue(device.heading, '°')],
      ['Telemetry source', device.source],
      ['Simulated offset', device.isSimulatedOffset ? 'Yes — shown on map' : 'No'],
    ].forEach(([label, value]) => addDetailField(fields, label, value));
    if (device.animalId) {
      [
        ['Animal breed / type', device.breed],
        ['Animal gender', device.gender],
        ['Animal age', formatValue(device.age, ' years')],
        ['Animal weight', formatValue(device.weight, ' kg')],
      ].forEach(([label, value]) => addDetailField(fields, label, value));
    }
    container.appendChild(fields);

    const buttons = document.createElement('div');
    buttons.className = 'gps-detail-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn-primary';
    edit.dataset.action = 'assign';
    edit.dataset.deviceId = device.deviceId;
    edit.textContent = device.animalId ? 'Edit Animal' : 'Assign Animal';
    buttons.appendChild(edit);
    container.appendChild(buttons);
  }

  function fitMapToAllDevices(targetMap = map) {
    if (!targetMap) return;
    const fixes = devices.filter(hasMapLocation);
    const points = fixes.map((device) => [device.latitude, device.longitude]);
    if (!points.length) {
      targetMap.setView([20, 0], 2);
      return;
    }
    if (points.length === 1) {
      targetMap.setView(points[0], 15);
      return;
    }
    targetMap.fitBounds(L.latLngBounds(points), { padding: [50, 50], maxZoom: 15 });
  }

  function renderMarkersOn(targetMap, targetMarkers, emptyElementId) {
    if (!targetMap) return;
    const mappedDeviceIds = new Set(devices.filter(hasMapLocation).map((device) => device.deviceId));
    targetMarkers.forEach((marker, deviceId) => {
      if (!mappedDeviceIds.has(deviceId)) {
        targetMap.removeLayer(marker);
        targetMarkers.delete(deviceId);
      }
    });
    devices.filter(hasMapLocation).forEach((device) => {
      const position = [device.latitude, device.longitude];
      const simulatedOffset = device.isSimulatedOffset === true;
      const icon = L.divIcon({
        className: '',
        html: `<span class="gps-device-marker${simulatedOffset ? ' gps-simulated-marker' : ''}"><i class="fas fa-location-dot"></i></span>`,
        iconSize: [36, 36],
        iconAnchor: [18, 30],
      });
      let marker = targetMarkers.get(device.deviceId);
      if (!marker) {
        marker = L.marker(position, { icon, title: device.animalName || device.deviceId }).addTo(targetMap);
        marker.options.simulatedOffset = simulatedOffset;
        marker.on('click', () => selectDevice(device.deviceId));
        targetMarkers.set(device.deviceId, marker);
      } else {
        marker.setLatLng(position);
        marker.options.title = device.animalName || device.deviceId;
        if (marker.options.simulatedOffset !== simulatedOffset) {
          marker.setIcon(icon);
          marker.options.simulatedOffset = simulatedOffset;
        }
      }
      const label = device.animalId
        ? `${device.animalName} · ${device.species}`
        : `${device.deviceId} · Unassigned`;
      const locationLabel = device.isSimulatedOffset === true ? ' · Simulated location' : '';
      marker.bindTooltip(`${escapeHtml(label + locationLabel)}<br>${device.latitude.toFixed(6)}, ${device.longitude.toFixed(6)}`);
    });
    document.getElementById(emptyElementId).hidden = devices.some(hasMapLocation);
  }

  function renderMapMarkers() {
    renderMarkersOn(map, markers, 'gpsMapEmpty');
    renderMarkersOn(fullMap, fullMarkers, 'gpsMapFullEmpty');
  }

  function removeHistoryLayers() {
    if (historyLayer && map) map.removeLayer(historyLayer);
    if (fullHistoryLayer && fullMap) fullMap.removeLayer(fullHistoryLayer);
    historyLayer = null;
    fullHistoryLayer = null;
  }

  function renderHistoryRows(container, points, emptyMessage) {
    if (!container) return;
    container.replaceChildren();
    if (!points.length) {
      container.textContent = emptyMessage;
      return;
    }
    const header = document.createElement('div');
    header.className = 'gps-history-row gps-history-row-header';
    ['Last seen', 'Coordinates', 'Speed', 'Accuracy', 'Heading'].forEach((label) => {
      const cell = document.createElement('span');
      cell.textContent = label;
      header.appendChild(cell);
    });
    container.appendChild(header);
    points.slice().reverse().slice(0, 100).forEach((point) => {
      const row = document.createElement('div');
      row.className = 'gps-history-row';
      [
        formatTimestamp(point.lastSeen),
        formatCoordinates(point.latitude, point.longitude),
        formatValue(point.speed, ' m/s'),
        formatValue(point.accuracy, ' m'),
        formatValue(point.heading, '°'),
      ].forEach((value) => {
        const cell = document.createElement('span');
        cell.textContent = value;
        row.appendChild(cell);
      });
      container.appendChild(row);
    });
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds)) return '—';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours) return `${hours}h ${minutes}m`;
    if (minutes) return `${minutes}m`;
    return `${seconds}s`;
  }

  function formatChartTimestamp(timestamp) {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
  }

  function renderHistoryStatistics(statistics = null) {
    const values = {
      historyFixCount: statistics ? statistics.fixCount : '—',
      historyDistance: statistics ? `${(statistics.distanceMeters / 1000).toFixed(2)} km` : '—',
      historyAverageSpeed: statistics && statistics.averageSpeedMps !== null
        ? `${statistics.averageSpeedMps.toFixed(2)} m/s` : '—',
      historyMaxSpeed: statistics && statistics.maxSpeedMps !== null
        ? `${statistics.maxSpeedMps.toFixed(2)} m/s` : '—',
      historyDuration: statistics ? formatDuration(statistics.durationSeconds) : '—',
    };
    Object.entries(values).forEach(([id, value]) => {
      document.getElementById(id).textContent = value;
    });
  }

  function renderSpeedChart(points) {
    const chart = document.getElementById('gpsSpeedChart');
    const empty = document.getElementById('gpsSpeedChartEmpty');
    chart.replaceChildren();
    const samples = points
      .filter((point) =>
        point.isSimulatedOffset !== true &&
        Number.isFinite(point.speed) &&
        point.speed >= 0 &&
        Number.isFinite(Date.parse(point.lastSeen)))
      .slice()
      .sort((left, right) => Date.parse(left.lastSeen) - Date.parse(right.lastSeen));
    if (!samples.length) {
      empty.hidden = false;
      empty.textContent = points.length
        ? 'No recorded speed values are available for this device.'
        : 'No GPS history has been recorded for this device.';
      return;
    }

    empty.hidden = true;
    const namespace = 'http://www.w3.org/2000/svg';
    const width = 760;
    const plotLeft = 48;
    const plotRight = 744;
    const plotTop = 22;
    const plotBottom = 222;
    const maxSpeed = Math.max(...samples.map((point) => point.speed), 1);
    const scaleMax = maxSpeed * 1.1;
    const firstTimestamp = Date.parse(samples[0].lastSeen);
    const lastTimestamp = Date.parse(samples[samples.length - 1].lastSeen);
    [0, 0.5, 1].forEach((ratio) => {
      const y = plotBottom - ratio * (plotBottom - plotTop);
      const line = document.createElementNS(namespace, 'line');
      line.setAttribute('x1', plotLeft);
      line.setAttribute('x2', plotRight);
      line.setAttribute('y1', y);
      line.setAttribute('y2', y);
      line.setAttribute('class', 'gps-speed-gridline');
      chart.appendChild(line);

      const label = document.createElementNS(namespace, 'text');
      label.setAttribute('x', plotLeft - 8);
      label.setAttribute('y', y + 4);
      label.setAttribute('text-anchor', 'end');
      label.setAttribute('class', 'gps-speed-axis-label');
      label.textContent = (scaleMax * ratio).toFixed(1);
      chart.appendChild(label);
    });

    const path = document.createElementNS(namespace, 'path');
    const coordinates = samples.map((point, index) => {
      const timestamp = Date.parse(point.lastSeen);
      const x = firstTimestamp === lastTimestamp
        ? (plotLeft + plotRight) / 2
        : plotLeft + ((timestamp - firstTimestamp) / (lastTimestamp - firstTimestamp)) *
          (plotRight - plotLeft);
      const y = plotBottom - (point.speed / scaleMax) * (plotBottom - plotTop);
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    });
    path.setAttribute('d', coordinates.join(' '));
    path.setAttribute('class', 'gps-speed-line');
    chart.appendChild(path);
    if (samples.length === 1) {
      const point = document.createElementNS(namespace, 'circle');
      point.setAttribute('cx', (plotLeft + plotRight) / 2);
      point.setAttribute('cy', plotBottom - (samples[0].speed / scaleMax) * (plotBottom - plotTop));
      point.setAttribute('r', '4');
      point.setAttribute('class', 'gps-speed-point');
      chart.appendChild(point);
    }

    const startLabel = document.createElementNS(namespace, 'text');
    startLabel.setAttribute('x', plotLeft);
    startLabel.setAttribute('y', 250);
    startLabel.setAttribute('class', 'gps-speed-axis-label');
    startLabel.textContent = formatChartTimestamp(samples[0].lastSeen);
    chart.appendChild(startLabel);
    const endLabel = document.createElementNS(namespace, 'text');
    endLabel.setAttribute('x', width - 8);
    endLabel.setAttribute('y', 250);
    endLabel.setAttribute('text-anchor', 'end');
    endLabel.setAttribute('class', 'gps-speed-axis-label');
    endLabel.textContent = formatChartTimestamp(samples[samples.length - 1].lastSeen);
    chart.appendChild(endLabel);
  }

  async function renderHistory(deviceId) {
    const lists = [
      document.getElementById('gpsHistoryList'),
      document.getElementById('gpsHistoryPageList'),
    ];
    const titles = [
      document.getElementById('gpsHistoryTitle'),
      document.getElementById('gpsHistoryPageTitle'),
    ];
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device) {
      titles.forEach((title) => { title.textContent = 'Select a GPS device'; });
      lists.forEach((list) => { list.textContent = 'History appears here after selecting a GPS device.'; });
      renderHistoryStatistics();
      renderSpeedChart([]);
      removeHistoryLayers();
      return;
    }
    titles.forEach((title) => { title.textContent = `${device.animalName || 'Unassigned'} · ${device.deviceId}`; });
    removeHistoryLayers();
    try {
      const history = await requestJson(`/api/gps/devices/${encodeURIComponent(deviceId)}/history?limit=5000`);
      if (deviceId !== selectedDeviceId) return;
      const points = history.items || [];
      renderHistoryStatistics(history.statistics);
      renderSpeedChart(points);
      lists.forEach((list) => renderHistoryRows(list, points, 'No GPS history has been recorded for this device.'));

      const mappedPoints = points.filter((point) =>
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude));
      if (map && mappedPoints.length > 1) {
        historyLayer = L.polyline(
          mappedPoints.map((point) => [point.latitude, point.longitude]),
          { color: '#4ade80', weight: 3, opacity: 0.8 },
        ).addTo(map);
      }
      if (fullMap && mappedPoints.length > 1) {
        fullHistoryLayer = L.polyline(
          mappedPoints.map((point) => [point.latitude, point.longitude]),
          { color: '#4ade80', weight: 3, opacity: 0.8 },
        ).addTo(fullMap);
      }
    } catch (error) {
      if (deviceId !== selectedDeviceId) return;
      console.error('GPS history request failed:', error);
      lists.forEach((list) => { list.textContent = 'Unable to load recorded GPS history.'; });
      renderHistoryStatistics();
      renderSpeedChart([]);
      showToast(error.message || 'Unable to load GPS history.', 'warning');
    }
  }

  function selectDevice(deviceId) {
    selectedDeviceId = deviceId;
    const device = devices.find((item) => item.deviceId === deviceId);
    const historySelect = document.getElementById('gpsHistoryDevice');
    if (historySelect && [...historySelect.options].some((option) => option.value === deviceId)) {
      historySelect.value = deviceId;
    }
    renderDeviceDetails(device);
    renderHistory(deviceId);
    if (map && hasMapLocation(device)) {
      map.setView([device.latitude, device.longitude], Math.max(map.getZoom(), 15));
      markers.get(deviceId)?.openTooltip();
    }
  }

  function renderAll() {
    updateStats();
    renderAnimalTable();
    renderSpeciesReport();
    renderHistoryDeviceOptions();
    renderDeviceTable();
    renderMapMarkers();
    if (selectedDeviceId && devices.some((device) => device.deviceId === selectedDeviceId)) {
      renderDeviceDetails(devices.find((device) => device.deviceId === selectedDeviceId));
      renderHistory(selectedDeviceId);
    } else if (selectedDeviceId) {
      selectedDeviceId = null;
      renderDeviceDetails(null);
      renderHistory(null);
    }
  }

  async function refreshDevices({ quiet = false } = {}) {
    if (refreshInProgress) return;
    refreshInProgress = true;
    try {
      const [deviceResult, animalResult] = await Promise.all([
        requestJson('/api/gps/devices'),
        requestJson('/api/gps/animals'),
      ]);
      if (!Array.isArray(deviceResult.items) || !Array.isArray(animalResult.items)) {
        throw new Error('GPS API responses must contain items arrays.');
      }
      devices = deviceResult.items;
      animals = animalResult.items;
      setApiStatus(true);
      renderAll();
      if (!quiet) showToast('GPS device data refreshed.', 'success');
    } catch (error) {
      const wasConnected = apiConnected;
      setApiStatus(false);
      console.error('GPS devices refresh failed:', error);
      if (!quiet || wasConnected) showToast(error.message || 'Unable to refresh GPS devices.', 'warning');
    } finally {
      refreshInProgress = false;
    }
  }

  function generateAnimalId(speciesValue = '') {
    const prefix = String(speciesValue || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'ANI';
    const usedIds = new Set([
      ...animals.map((animal) => animal.animalId),
      ...devices.map((device) => device.animalId).filter(Boolean),
    ]);
    let animalId = '';
    do {
      animalId = `WIS-${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    } while (usedIds.has(animalId));
    return animalId;
  }

  function setAnimalFormValues(animal = null, animalId = '') {
    const idInput = document.getElementById('assignedAnimalId');
    idInput.value = animal ? animal.animalId : animalId;
    idInput.readOnly = true;
    idInput.required = false;
    document.getElementById('assignedAnimalName').value = animal?.animalName || '';
    document.getElementById('assignedSpecies').value = animal?.species || '';
    document.getElementById('assignedBreed').value = animal?.breed || '';
    document.getElementById('assignedGender').value = animal?.gender || '';
    document.getElementById('assignedAge').value = animal?.age ?? '';
    document.getElementById('assignedWeight').value = animal?.weight ?? '';
    document.getElementById('assignedImageUrl').value =
      typeof animal?.imageUrl === 'string' && !animal.imageUrl.startsWith('data:')
        ? animal.imageUrl : '';
    selectedImageData = animal?.imageUrl?.startsWith('data:image/') ? animal.imageUrl : '';
    const preview = document.getElementById('assignedImagePreview');
    const imageSource = selectedImageData || animal?.imageUrl || '';
    preview.src = imageSource;
    preview.hidden = !imageSource;
    document.getElementById('assignedImageFile').value = '';
  }

  function openAssignment(deviceId) {
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device) return;
    assignmentDeviceId = deviceId;
    selectedDeviceId = deviceId;
    const existingAnimal = device.animalId
      ? (animals.find((item) => item.animalId === device.animalId) || {
        animalId: device.animalId,
        animalName: device.animalName,
        species: device.species,
        breed: device.breed,
        gender: device.gender,
        age: device.age,
        weight: device.weight,
        imageUrl: device.imageUrl,
      })
      : null;
    if (existingAnimal) {
      assignmentMode = 'edit';
      currentAnimalId = existingAnimal.animalId;
      document.getElementById('assignmentTitle').textContent = 'Edit Animal for GPS Device';
      document.getElementById('assignmentDeviceLabel').textContent = `GPS device: ${device.deviceId}`;
      setAnimalFormValues(existingAnimal);
    } else {
      assignmentMode = 'new';
      currentAnimalId = generateAnimalId();
      document.getElementById('assignmentTitle').textContent = 'Assign Animal to GPS Device';
      document.getElementById('assignmentDeviceLabel').textContent =
        `GPS device: ${device.deviceId} · new animal ID generated automatically`;
      setAnimalFormValues(null, currentAnimalId);
    }
    document.getElementById('animalAssignmentModal').classList.add('open');
  }

  function openAnimalEditor(animalId) {
    const animal = animals.find((item) => item.animalId === animalId);
    if (!animal) return;
    assignmentDeviceId = null;
    assignmentMode = 'edit';
    currentAnimalId = animal.animalId;
    document.getElementById('assignmentTitle').textContent = 'Edit Animal Record';
    document.getElementById('assignmentDeviceLabel').textContent =
      animal.deviceIds.length ? `Linked GPS devices: ${animal.deviceIds.join(', ')}` : 'This animal is not currently linked to a GPS device.';
    setAnimalFormValues(animal);
    document.getElementById('animalAssignmentModal').classList.add('open');
  }

  async function saveAssignment(event) {
    event.preventDefault();
    const button = document.getElementById('saveAnimalAssignment');
    const payload = {
      animalId: currentAnimalId || document.getElementById('assignedAnimalId').value.trim(),
      animalName: document.getElementById('assignedAnimalName').value.trim(),
      species: document.getElementById('assignedSpecies').value,
      breed: document.getElementById('assignedBreed').value.trim(),
      gender: document.getElementById('assignedGender').value,
      age: document.getElementById('assignedAge').value === '' ? null : Number(document.getElementById('assignedAge').value),
      weight: document.getElementById('assignedWeight').value === '' ? null : Number(document.getElementById('assignedWeight').value),
      imageUrl: selectedImageData || document.getElementById('assignedImageUrl').value.trim(),
    };
    button.disabled = true;
    try {
      const path = assignmentDeviceId
        ? `/api/gps/devices/${encodeURIComponent(assignmentDeviceId)}/assign`
        : `/api/gps/animals/${encodeURIComponent(payload.animalId)}`;
      await requestJson(path, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      document.getElementById('animalAssignmentModal').classList.remove('open');
      await refreshDevices({ quiet: true });
      showToast(assignmentDeviceId
        ? `Animal saved for ${assignmentDeviceId}.`
        : 'Animal record updated.', 'success');
    } catch (error) {
      console.error('GPS animal assignment failed:', error);
      showToast(error.message || 'Unable to save animal details.', 'warning');
    } finally {
      button.disabled = false;
    }
  }

  async function deleteGpsDevice(deviceId) {
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device || !window.confirm(
      `Permanently delete GPS device ${deviceId} and all of its recorded route history? This cannot be undone.`,
    )) return;
    try {
      await requestJson(`/api/gps/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
      if (selectedDeviceId === deviceId) selectedDeviceId = null;
      await refreshDevices({ quiet: true });
      showToast(`GPS device ${deviceId} and its history were deleted.`, 'success');
    } catch (error) {
      console.error('GPS device deletion failed:', error);
      showToast(error.message || 'Unable to delete GPS device.', 'warning');
    }
  }

  async function deleteAnimalRecord(animalId) {
    const animal = animals.find((item) => item.animalId === animalId);
    if (!animal || !window.confirm(
      `Delete ${animal.animalName} (${animalId})? Its assignments will be cleared, but GPS devices and their history will remain.`,
    )) return;
    try {
      await requestJson(`/api/gps/animals/${encodeURIComponent(animalId)}`, { method: 'DELETE' });
      await refreshDevices({ quiet: true });
      showToast(`Animal ${animalId} was deleted. GPS devices and history were kept.`, 'success');
    } catch (error) {
      console.error('Animal deletion failed:', error);
      showToast(error.message || 'Unable to delete animal.', 'warning');
    }
  }

  function csvCell(value) {
    let text = value === null || value === undefined ? '' : String(value);
    if (typeof value === 'string' && /^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function downloadReport() {
    const liveSpeeds = devices
      .filter((device) => device.status === 'online' && device.isSimulatedOffset !== true)
      .map((device) => device.speed)
      .filter((speed) => Number.isFinite(speed) && speed >= 0);
    const assignedAnimalCount = new Set(
      devices.filter((device) => device.animalId).map((device) => device.animalId),
    ).size;
    const averageSpeed = liveSpeeds.length
      ? liveSpeeds.reduce((sum, speed) => sum + speed, 0) / liveSpeeds.length
      : '';
    const rows = [
      ['WIS GPS Telemetry Report'],
      ['Generated at', new Date().toISOString()],
      ['GPS devices', devices.length],
      ['Registered animals', animals.length],
      ['Assigned animals', assignedAnimalCount],
      ['Online devices', devices.filter((device) => device.status === 'online').length],
      ['Recent fixes (5 minutes)', devices.filter(isRecent).length],
      ['Low battery devices (≤20%)', devices.filter((device) => Number.isFinite(device.battery) && device.battery <= 20).length],
      ['Average live speed (m/s)', averageSpeed],
      ['Maximum live speed (m/s)', liveSpeeds.length ? Math.max(...liveSpeeds) : ''],
      [],
      [
        'Device ID', 'Animal ID', 'Animal name', 'Species', 'Type', 'Battery (%)', 'Signal',
        'Status', 'Last seen', 'Latitude', 'Longitude', 'Accuracy (m)', 'Altitude (m)',
        'Speed (m/s)', 'Heading (degrees)', 'Simulated offset',
      ],
      ...devices.map((device) => [
        device.deviceId,
        device.animalId,
        device.animalName,
        device.species,
        device.type,
        device.battery,
        device.signal,
        device.status,
        device.lastSeen,
        device.latitude,
        device.longitude,
        device.accuracy,
        device.altitude,
        device.speed,
        device.heading,
        device.isSimulatedOffset,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `wis-telemetry-report-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function locateDevice(deviceId) {
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device || !hasMapLocation(device)) {
      showToast('No GPS coordinates are available for this device.', 'info');
      return;
    }
    document.querySelector('.nav-item[data-page="map"]').click();
    if (fullMap) {
      fullMap.invalidateSize();
      fullMap.setView([device.latitude, device.longitude], 16);
      fullMarkers.get(deviceId)?.openTooltip();
    }
    selectDevice(deviceId);
  }

  function initializeMap() {
    if (!window.L) {
      document.getElementById('gpsMapEmpty').textContent = 'Map service is unavailable. GPS records remain available in the device table.';
      document.getElementById('gpsMapFullEmpty').textContent = 'Map service is unavailable. GPS records remain available in the device table.';
      return;
    }
    const tileOptions = {
      maxZoom: 19,
      attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    };
    const tileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    const mapElement = document.getElementById('gpsMap');
    const fullMapElement = document.getElementById('gpsMapFull');
    if (mapElement) {
      map = L.map(mapElement, { center: [20, 0], zoom: 2, zoomControl: false });
      L.tileLayer(tileUrl, tileOptions).addTo(map);
      document.getElementById('gpsZoomIn').addEventListener('click', () => map.zoomIn());
      document.getElementById('gpsZoomOut').addEventListener('click', () => map.zoomOut());
    }
    if (fullMapElement) {
      fullMap = L.map(fullMapElement, { center: [20, 0], zoom: 2, zoomControl: false });
      L.tileLayer(tileUrl, tileOptions).addTo(fullMap);
      document.getElementById('gpsFullZoomIn').addEventListener('click', () => fullMap.zoomIn());
      document.getElementById('gpsFullZoomOut').addEventListener('click', () => fullMap.zoomOut());
    }
    renderMapMarkers();
  }

  document.querySelectorAll('.nav-item[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item === button));
      document.querySelectorAll('.page').forEach((page) => page.classList.toggle('active', page.id === `page-${button.dataset.page}`));
      window.setTimeout(() => {
        if (button.dataset.page === 'dashboard' && map) map.invalidateSize();
        if (button.dataset.page === 'map' && fullMap) fullMap.invalidateSize();
      }, 50);
    });
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'assign') openAssignment(button.dataset.deviceId);
    if (button.dataset.action === 'locate') locateDevice(button.dataset.deviceId);
    if (button.dataset.action === 'edit-animal') openAnimalEditor(button.dataset.animalId);
    if (button.dataset.action === 'delete-animal') deleteAnimalRecord(button.dataset.animalId);
    if (button.dataset.action === 'delete-device') deleteGpsDevice(button.dataset.deviceId);
  });

  document.querySelectorAll('[data-close="animalAssignmentModal"]').forEach((button) => {
    button.addEventListener('click', () => document.getElementById('animalAssignmentModal').classList.remove('open'));
  });
  document.getElementById('animalAssignmentModal').addEventListener('click', (event) => {
    if (event.target.id === 'animalAssignmentModal') event.currentTarget.classList.remove('open');
  });
  document.getElementById('animalAssignmentForm').addEventListener('submit', saveAssignment);
  document.getElementById('assignedSpecies').addEventListener('change', (event) => {
    if (assignmentMode !== 'new') return;
    currentAnimalId = generateAnimalId(event.target.value);
    document.getElementById('assignedAnimalId').value = currentAnimalId;
  });

  document.getElementById('assignedImageFile').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      event.target.value = '';
      showToast('Choose a JPEG, PNG, or WebP image no larger than 2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      selectedImageData = String(reader.result);
      const preview = document.getElementById('assignedImagePreview');
      preview.src = selectedImageData;
      preview.hidden = false;
      document.getElementById('assignedImageUrl').value = '';
    });
    reader.readAsDataURL(file);
  });
  document.getElementById('assignedImageUrl').addEventListener('input', () => { selectedImageData = ''; });
  document.getElementById('refreshGpsBtn').addEventListener('click', () => refreshDevices());
  document.getElementById('refreshDevicesBtn').addEventListener('click', () => refreshDevices());
  document.getElementById('downloadReportBtn').addEventListener('click', downloadReport);
  document.getElementById('fitGpsMapBtn').addEventListener('click', () => fitMapToAllDevices());
  document.getElementById('fitGpsMapFullBtn').addEventListener('click', () => fitMapToAllDevices(fullMap));
  document.getElementById('gpsHistoryDevice').addEventListener('change', (event) => {
    selectedDeviceId = event.target.value || null;
    renderHistory(selectedDeviceId);
  });

  window.WIS_GPS_DASHBOARD = {
    getMap: () => map,
    getFullMap: () => fullMap,
    getDevices: () => devices,
    getAnimals: () => animals,
    requestJson,
    showToast,
    formatDuration,
    showMapPage: () => document.querySelector('.nav-item[data-page="map"]')?.click(),
  };

  initializeMap();
  renderAll();
  refreshDevices({ quiet: true });
  window.setInterval(() => refreshDevices({ quiet: true }), refreshIntervalMs);
  window.setInterval(updateStats, 15_000);
})();
