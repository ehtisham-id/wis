(() => {
  const refreshIntervalMs = 5_000;
  const latestFixWindowMs = 5 * 60_000;
  let devices = Array.isArray(window.WIS_INITIAL_STATE?.devices) ? window.WIS_INITIAL_STATE.devices : [];
  let map;
  let selectedDeviceId = null;
  let selectedImageData = '';
  let historyLayer = null;
  let refreshInProgress = false;
  let apiConnected = false;
  const markers = new Map();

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
    document.getElementById('apiStatusText').textContent = connected ? 'Live telemetry connected' : 'Telemetry connection unavailable';
    document.getElementById('apiStatusDot').classList.toggle('offline', !connected);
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

  function hasRealLocation(device) {
    return Number.isFinite(device.latitude) &&
      Number.isFinite(device.longitude) &&
      device.isSimulatedOffset !== true;
  }

  function updateStats() {
    document.getElementById('gpsDeviceCount').textContent = devices.length;
    document.getElementById('gpsRecentCount').textContent = devices.filter(isRecent).length;
    document.getElementById('gpsAssignedCount').textContent = devices.filter((device) => device.animalId).length;
    document.getElementById('gpsUnassignedCount').textContent = devices.filter((device) => !device.animalId).length;
  }

  function renderDeviceTable() {
    const tbody = document.getElementById('devicesTableBody');
    tbody.replaceChildren();
    if (!devices.length) {
      const row = tbody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 8;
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
      locateButton.disabled = !hasRealLocation(device);
      actions.append(assignButton, locateButton);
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
      ['Simulated offset', device.isSimulatedOffset ? 'Yes — excluded from map' : 'No'],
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

  function fitMapToRealFixes() {
    if (!map) return;
    const fixes = devices.filter(hasRealLocation);
    const points = fixes.map((device) => [device.latitude, device.longitude]);
    if (!points.length) {
      map.setView([20, 0], 2);
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [50, 50], maxZoom: 15 });
  }

  function renderMapMarkers() {
    if (!map) return;
    const actualDeviceIds = new Set(devices.filter(hasRealLocation).map((device) => device.deviceId));
    markers.forEach((marker, deviceId) => {
      if (!actualDeviceIds.has(deviceId)) {
        map.removeLayer(marker);
        markers.delete(deviceId);
      }
    });
    devices.filter(hasRealLocation).forEach((device) => {
      const position = [device.latitude, device.longitude];
      let marker = markers.get(device.deviceId);
      if (!marker) {
        const icon = L.divIcon({
          className: '',
          html: '<span class="gps-device-marker"><i class="fas fa-location-dot"></i></span>',
          iconSize: [36, 36],
          iconAnchor: [18, 30],
        });
        marker = L.marker(position, { icon, title: device.animalName || device.deviceId }).addTo(map);
        marker.on('click', () => selectDevice(device.deviceId));
        markers.set(device.deviceId, marker);
      } else {
        marker.setLatLng(position);
        marker.options.title = device.animalName || device.deviceId;
      }
      const label = device.animalId
        ? `${device.animalName} · ${device.species}`
        : `${device.deviceId} · Unassigned`;
      marker.bindTooltip(`${escapeHtml(label)}<br>${device.latitude.toFixed(6)}, ${device.longitude.toFixed(6)}`);
    });
    document.getElementById('gpsMapEmpty').hidden = devices.some(hasRealLocation);
  }

  async function renderHistory(deviceId) {
    const list = document.getElementById('gpsHistoryList');
    const title = document.getElementById('gpsHistoryTitle');
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device) {
      title.textContent = 'Select an assigned device';
      list.textContent = 'History appears here after selecting a GPS device.';
      if (historyLayer && map) map.removeLayer(historyLayer);
      historyLayer = null;
      return;
    }
    title.textContent = `${device.animalName || 'Unassigned'} · ${device.deviceId}`;
    if (historyLayer && map) map.removeLayer(historyLayer);
    historyLayer = null;
    try {
      const history = await requestJson(`/api/gps/devices/${encodeURIComponent(deviceId)}/history?limit=500`);
      if (deviceId !== selectedDeviceId) return;
      const points = history.items || [];
      list.replaceChildren();
      if (!points.length) {
        list.textContent = 'No GPS history has been recorded for this device.';
      } else {
        const header = document.createElement('div');
        header.className = 'gps-history-row gps-history-row-header';
        ['Last seen', 'Coordinates', 'Speed', 'Accuracy', 'Heading'].forEach((label) => {
          const cell = document.createElement('span');
          cell.textContent = label;
          header.appendChild(cell);
        });
        list.appendChild(header);
        points.slice().reverse().slice(0, 30).forEach((point) => {
          const row = document.createElement('div');
          row.className = 'gps-history-row';
          [
            formatTimestamp(point.lastSeen),
            formatCoordinates(point.latitude, point.longitude),
            formatValue(point.speed, ' m/s'),
            formatValue(point.accuracy, ' m'),
            `${point.heading}°`,
          ].forEach((value) => {
            const cell = document.createElement('span');
            cell.textContent = value;
            row.appendChild(cell);
          });
          list.appendChild(row);
        });
      }

      const mappedPoints = points.filter((point) =>
        point.isSimulatedOffset !== true &&
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude));
      if (map && mappedPoints.length > 1) {
        historyLayer = L.polyline(
          mappedPoints.map((point) => [point.latitude, point.longitude]),
          { color: '#4ade80', weight: 3, opacity: 0.8 },
        ).addTo(map);
      }
    } catch (error) {
      if (deviceId !== selectedDeviceId) return;
      console.error('GPS history request failed:', error);
      list.textContent = 'Unable to load recorded GPS history.';
      showToast(error.message || 'Unable to load GPS history.', 'warning');
    }
  }

  function selectDevice(deviceId) {
    selectedDeviceId = deviceId;
    const device = devices.find((item) => item.deviceId === deviceId);
    renderDeviceDetails(device);
    renderHistory(deviceId);
    if (map && hasRealLocation(device)) {
      map.setView([device.latitude, device.longitude], Math.max(map.getZoom(), 15));
      markers.get(deviceId)?.openTooltip();
    }
  }

  function renderAll() {
    updateStats();
    renderDeviceTable();
    renderMapMarkers();
    if (selectedDeviceId && devices.some((device) => device.deviceId === selectedDeviceId)) {
      renderDeviceDetails(devices.find((device) => device.deviceId === selectedDeviceId));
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
      const deviceResult = await requestJson('/api/gps/devices');
      if (!Array.isArray(deviceResult.items)) {
        throw new Error('GPS API response must contain an items array.');
      }
      devices = deviceResult.items;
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

  function openAssignment(deviceId) {
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device) return;
    selectedDeviceId = deviceId;
    document.getElementById('assignmentDeviceLabel').textContent = `GPS device: ${device.deviceId}`;
    document.getElementById('assignedAnimalId').value = device.animalId || '';
    document.getElementById('assignedAnimalName').value = device.animalName || '';
    document.getElementById('assignedSpecies').value = device.species || '';
    document.getElementById('assignedBreed').value = device.breed || '';
    document.getElementById('assignedGender').value = device.gender || '';
    document.getElementById('assignedAge').value = device.age ?? '';
    document.getElementById('assignedWeight').value = device.weight ?? '';
    document.getElementById('assignedImageUrl').value =
      typeof device.imageUrl === 'string' && !device.imageUrl.startsWith('data:') ? device.imageUrl : '';
    selectedImageData = device.imageUrl?.startsWith('data:image/') ? device.imageUrl : '';
    const preview = document.getElementById('assignedImagePreview');
    const imageSource = selectedImageData || device.imageUrl || '';
    preview.src = imageSource;
    preview.hidden = !imageSource;
    document.getElementById('assignedImageFile').value = '';
    document.getElementById('animalAssignmentModal').classList.add('open');
  }

  async function saveAssignment(event) {
    event.preventDefault();
    const button = document.getElementById('saveAnimalAssignment');
    const deviceId = selectedDeviceId;
    if (!deviceId) return;
    const payload = {
      animalId: document.getElementById('assignedAnimalId').value.trim(),
      animalName: document.getElementById('assignedAnimalName').value.trim(),
      species: document.getElementById('assignedSpecies').value.trim(),
      breed: document.getElementById('assignedBreed').value.trim(),
      gender: document.getElementById('assignedGender').value.trim(),
      age: document.getElementById('assignedAge').value === '' ? null : Number(document.getElementById('assignedAge').value),
      weight: document.getElementById('assignedWeight').value === '' ? null : Number(document.getElementById('assignedWeight').value),
      imageUrl: selectedImageData || document.getElementById('assignedImageUrl').value.trim(),
    };
    button.disabled = true;
    try {
      const device = await requestJson(`/api/gps/devices/${encodeURIComponent(deviceId)}/assign`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      devices = devices.map((item) => item.deviceId === device.deviceId ? device : item);
      document.getElementById('animalAssignmentModal').classList.remove('open');
      renderAll();
      renderHistory(deviceId);
      showToast(`Animal details saved for ${deviceId}.`, 'success');
    } catch (error) {
      console.error('GPS animal assignment failed:', error);
      showToast(error.message || 'Unable to save animal details.', 'warning');
    } finally {
      button.disabled = false;
    }
  }

  function locateDevice(deviceId) {
    const device = devices.find((item) => item.deviceId === deviceId);
    if (!device || !hasRealLocation(device)) {
      showToast('No real GPS fix is available for this device.', 'info');
      return;
    }
    document.querySelector('.nav-item[data-page="dashboard"]').click();
    if (map) {
      map.invalidateSize();
      map.setView([device.latitude, device.longitude], 16);
      markers.get(deviceId)?.openTooltip();
    }
    selectDevice(deviceId);
  }

  function initializeMap() {
    const element = document.getElementById('gpsMap');
    if (!element || !window.L) {
      document.getElementById('gpsMapEmpty').textContent = 'Map service is unavailable. GPS records remain available in the device table.';
      return;
    }
    map = L.map(element, { center: [20, 0], zoom: 2, zoomControl: false });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    }).addTo(map);
    document.getElementById('gpsZoomIn').addEventListener('click', () => map.zoomIn());
    document.getElementById('gpsZoomOut').addEventListener('click', () => map.zoomOut());
    renderMapMarkers();
  }

  document.querySelectorAll('.nav-item[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item === button));
      document.querySelectorAll('.page').forEach((page) => page.classList.toggle('active', page.id === `page-${button.dataset.page}`));
      if (button.dataset.page === 'dashboard' && map) window.setTimeout(() => map.invalidateSize(), 50);
    });
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'assign') openAssignment(button.dataset.deviceId);
    if (button.dataset.action === 'locate') locateDevice(button.dataset.deviceId);
  });

  document.querySelectorAll('[data-close="animalAssignmentModal"]').forEach((button) => {
    button.addEventListener('click', () => document.getElementById('animalAssignmentModal').classList.remove('open'));
  });
  document.getElementById('animalAssignmentModal').addEventListener('click', (event) => {
    if (event.target.id === 'animalAssignmentModal') event.currentTarget.classList.remove('open');
  });
  document.getElementById('animalAssignmentForm').addEventListener('submit', saveAssignment);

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
  document.getElementById('fitGpsMapBtn').addEventListener('click', fitMapToRealFixes);

  initializeMap();
  renderAll();
  refreshDevices({ quiet: true });
  window.setInterval(() => refreshDevices({ quiet: true }), refreshIntervalMs);
  window.setInterval(updateStats, 15_000);
})();
