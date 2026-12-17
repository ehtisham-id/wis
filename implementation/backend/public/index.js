(() => {
  const apiBase = '/api';
  const refreshIntervalMs = 2_000;
  let refreshInProgress = false;
  let initialLoadComplete = false;
  let apiConnected = false;
  let simulationRunning = true;
  let zoneSignature = '';
  let searchTimer = null;
  let searchSequence = 0;
  const searchItems = new Map();

  if (window.WIS_INITIAL_STATE?.sampleMode) {
    return;
  }

  async function request(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
    const body = await response.json();
    if (!response.ok) {
      const error = new Error(body.error || `Request failed (${response.status})`);
      error.status = response.status;
      error.field = body.field;
      throw error;
    }
    return body;
  }

  function showError(error) {
    console.error('WIS API request failed:', error);
    showToast(error.message || 'The API request failed', 'warning');
  }

  function normalizeZone(zone) {
    return { ...zone, center: [zone.center.lat, zone.center.lng] };
  }

  function setSimulationStatus(running) {
    simulationRunning = running;
    const button = document.getElementById('toggleSim');
    if (button) {
      button.textContent = running ? 'ON' : 'OFF';
      button.classList.toggle('on', running);
    }
    const statusText = document.querySelector('.sim-card p');
    if (statusText) {
      statusText.textContent = `${running ? 'Wildlife movement is demo-simulated' : 'Wildlife simulation is paused'}. Dog, cat, and cow map points use received phone GPS fixes only.`;
    }
  }

  function renderFromState(state) {
    animals = state.animals;
    ZONES = state.zones.map(normalizeZone);
    zoneSignature = JSON.stringify(ZONES);
    incidents = state.incidents.map((incident) => ({
      ...incident,
      animal: incident.animal || '—',
      time: formatTime(incident.time),
    }));
    tasks = state.tasks;
    devices = state.devices.map((device) => ({ ...device, animal: device.animal || '—' }));
    users = state.users;
    animalTrails = { ...animalTrails, ...(state.histories || {}) };

    if (!animals.some((animal) => animal.id === selectedAnimalId)) {
      selectedAnimalId = animals[0]?.id;
    }

    const activeFilter = document.querySelector('.filter-btn[data-filter].active')?.dataset.filter || 'all';
    renderSpeciesList();
    renderAnimalsTable(activeFilter);
    renderIncidentsTable();
    renderRecentIncidents();
    renderTasks();
    renderDevicesTable();
    renderUsersTable();
    renderRecentActivity();
    updateZoneSelects();
    updateLivePanel();
    if (selectedAnimalId) selectAnimal(selectedAnimalId);
    if (map) {
      addZoneRectangles(map);
      renderAnimalMarkers('animalMarkers', map);
    }
    if (mapFull) {
      addZoneRectangles(mapFull);
      renderAnimalMarkers('animalMarkersFull', mapFull);
    }
    if (mapFullscreen) {
      addZoneRectangles(mapFullscreen);
      renderAnimalMarkers('animalMarkersFullscreen', mapFullscreen);
    }
    renderZoneGrid();
    updateCharts();
    updateIncidentStats();
    if (state.analytics) renderAnalytics(state.analytics);
    if (state.simulation) setSimulationStatus(state.simulation.running);
  }

  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value || '—';
    const elapsedMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
    if (elapsedMinutes < 1) return 'just now';
    if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;
    if (elapsedMinutes < 24 * 60) return `${Math.floor(elapsedMinutes / 60)}h ago`;
    return `${Math.floor(elapsedMinutes / (24 * 60))}d ago`;
  }

  function updateIncidentStats() {
    const values = document.querySelectorAll('#page-incidents .stat-card-value');
    if (values.length >= 3) {
      values[0].textContent = incidents.length;
      values[1].textContent = incidents.filter((incident) => incident.status === 'Open').length;
      values[2].textContent = incidents.filter((incident) => incident.status === 'Resolved').length;
    }
    const lastUpdated = document.getElementById('incidentLastUpdated');
    if (lastUpdated) {
      lastUpdated.textContent = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    const badge = document.getElementById('notifBadge');
    if (badge) {
      const openCount = incidents.filter((incident) => incident.status === 'Open').length;
      badge.textContent = String(openCount);
      badge.style.display = openCount ? 'flex' : 'none';
    }
  }

  function renderAnalytics(analytics) {
    document.getElementById('dashboardTotal').textContent = analytics.totalAnimals;
    document.getElementById('dashboardHealthy').textContent = analytics.healthy;
    document.getElementById('dashboardWarning').textContent = analytics.warning;
    document.getElementById('dashboardCritical').textContent = analytics.critical;
    document.getElementById('reportTotal').textContent = analytics.totalAnimals;
    document.getElementById('reportHealthy').textContent = analytics.healthy;
    document.getElementById('reportAvgTemp').innerHTML = `${Number(analytics.avgTemp).toFixed(1)}<small style="font-size:0.9rem;">°C</small>`;
    document.getElementById('reportAvgHR').innerHTML = `${Math.round(analytics.avgHR)}<small style="font-size:0.9rem;">bpm</small>`;

    if (healthDistChartInst) {
      healthDistChartInst.data.datasets[0].data = [analytics.healthy, analytics.warning, analytics.critical];
      healthDistChartInst.update('none');
    }
    if (speciesChartInst) {
      speciesChartInst.data.labels = Object.keys(analytics.speciesCounts);
      speciesChartInst.data.datasets[0].data = Object.values(analytics.speciesCounts);
      speciesChartInst.update('none');
    }
    if (zonePopChartInst) {
      zonePopChartInst.data.labels = ZONES.map((zone) => zone.name.split(' ')[0]);
      zonePopChartInst.data.datasets[0].data = ZONES.map((zone) => analytics.zoneCounts[zone.id] || 0);
      zonePopChartInst.update('none');
    }
    if (activityChartInst && analytics.activitySeries.length) {
      activityChartInst.data.labels = analytics.activitySeries.map((point) => point.date.slice(5));
      activityChartInst.data.datasets[0].data = analytics.activitySeries.map((point) => point.activeAnimals);
      activityChartInst.update('none');
    }
  }

  async function loadAllData() {
    const [animalPage, zoneData, alertData, taskData, deviceData, userData, analytics, simulation] = await Promise.all([
      request('/animals?limit=100'),
      request('/zones'),
      request('/alerts'),
      request('/tasks'),
      request('/devices'),
      request('/users'),
      request('/analytics'),
      request('/simulation'),
    ]);
    const selected = animalPage.items.find((animal) => animal.id === selectedAnimalId) || animalPage.items[0];
    const historyData = selected
      ? await request(`/animals/${encodeURIComponent(selected.id)}/history?limit=200`)
      : null;
    const histories = selected
      ? { [selected.id]: historyData.points.map((point) => ({ ...point, time: new Date(point.time).getTime() })) }
      : {};

    renderFromState({
      animals: animalPage.items,
      zones: zoneData.items,
      incidents: alertData.items,
      tasks: taskData.items,
      devices: deviceData.items,
      users: userData.items,
      analytics,
      simulation,
      histories: { ...animalTrails, ...histories },
    });
  }

  async function refreshLiveData() {
    if (refreshInProgress) return;
    refreshInProgress = true;
    try {
      const [animalPage, zoneData, alertData, taskData, deviceData, userData, analytics, simulation] = await Promise.all([
        request('/animals?limit=100'),
        request('/zones'),
        request('/alerts'),
        request('/tasks'),
        request('/devices'),
        request('/users'),
        request('/analytics'),
        request('/simulation'),
      ]);
      animals = animalPage.items;
      incidents = alertData.items.map((incident) => ({
        ...incident,
        animal: incident.animal || '—',
        time: formatTime(incident.time),
      }));
      renderRecentIncidents();
      tasks = taskData.items;
      devices = deviceData.items.map((device) => ({ ...device, animal: device.animal || '—' }));
      users = userData.items;
      const zones = zoneData.items.map(normalizeZone);
      const nextZoneSignature = JSON.stringify(zones);
      if (nextZoneSignature !== zoneSignature) {
        ZONES = zones;
        zoneSignature = nextZoneSignature;
        if (map) addZoneRectangles(map);
        if (mapFull) addZoneRectangles(mapFull);
        if (mapFullscreen) addZoneRectangles(mapFullscreen);
        renderZoneGrid();
        if (!document.querySelector('.modal-overlay.open')) updateZoneSelects();
      }
      renderRecentActivity();
      updateLivePanel();
      const activeFilter = document.querySelector('.filter-btn[data-filter].active')?.dataset.filter || 'all';
      renderAnimalsTable(activeFilter);
      updateIncidentStats();
      if (document.getElementById('page-incidents').classList.contains('active')) renderIncidentsTable();
      if (document.getElementById('page-tasks').classList.contains('active')) renderTasks();
      if (document.getElementById('page-devices').classList.contains('active')) renderDevicesTable();
      if (document.getElementById('page-users').classList.contains('active')) renderUsersTable();
      updateAllMarkers();
      if (map) renderAnimalMarkers('animalMarkers', map);
      if (mapFull) renderAnimalMarkers('animalMarkersFull', mapFull);
      if (mapFullscreen) renderAnimalMarkers('animalMarkersFullscreen', mapFullscreen);
      updateCharts();
      renderAnalytics(analytics);
      setSimulationStatus(simulation.running);
      apiConnected = true;
      if (document.getElementById('ptab-history').style.display !== 'none' && selectedAnimalId) {
        const history = await request(`/animals/${encodeURIComponent(selectedAnimalId)}/history?limit=200`);
        animalTrails[selectedAnimalId] = history.points.map((point) => ({
          ...point,
          time: new Date(point.time).getTime(),
        }));
        renderAnimalHistory(selectedAnimalId);
      }
    } catch (error) {
      if (!initialLoadComplete || apiConnected) showError(error);
      apiConnected = false;
    } finally {
      initialLoadComplete = true;
      refreshInProgress = false;
    }
  }

  async function refreshAll() {
    await loadAllData();
    apiConnected = true;
  }

  function hideSearchResults() {
    const results = document.getElementById('searchResults');
    const input = document.getElementById('globalSearch');
    if (!results || !input) return;
    results.classList.remove('open');
    results.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
  }

  function showSearchResults(query, animalItems, zoneItems) {
    const results = document.getElementById('searchResults');
    const input = document.getElementById('globalSearch');
    if (!results || !input) return;
    results.replaceChildren();
    searchItems.clear();
    const items = [
      ...animalItems.map((animal) => ({
        kind: 'animal',
        id: animal.id,
        label: `${animal.id} · ${animal.name}`,
        detail: `${animal.species} · ${animal.breed}`,
        icon: 'fa-paw',
        value: animal,
      })),
      ...zoneItems.map((zone) => ({
        kind: 'zone',
        id: zone.id,
        label: zone.name,
        detail: 'Habitat zone',
        icon: 'fa-map-marker-alt',
        value: zone,
      })),
    ];

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = `No matches for "${query}"`;
      results.appendChild(empty);
    } else {
      items.forEach((item) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'search-result';
        option.setAttribute('role', 'option');
        option.dataset.kind = item.kind;
        option.dataset.id = item.id;
        searchItems.set(`${item.kind}:${item.id}`, item.value);
        option.innerHTML = `<i class="fas ${item.icon}"></i>`;
        const copy = document.createElement('span');
        copy.className = 'search-result-copy';
        const label = document.createElement('strong');
        label.textContent = item.label;
        const detail = document.createElement('span');
        detail.textContent = item.detail;
        copy.append(label, detail);
        option.appendChild(copy);
        results.appendChild(option);
      });
    }

    results.classList.add('open');
    input.setAttribute('aria-expanded', 'true');
  }

  async function search(query, sequence) {
    const term = query.toLowerCase();
    let animalItems = animals.filter((animal) =>
      [animal.id, animal.name, animal.species, animal.breed]
        .some((value) => String(value).toLowerCase().includes(term)));
    const zoneItems = ZONES.filter((zone) => zone.name.toLowerCase().includes(term));

    try {
      const response = await request(`/animals?search=${encodeURIComponent(query)}&limit=8`);
      animalItems = response.items;
    } catch (error) {
      if (apiConnected) console.warn('WIS search API request failed; using local results:', error);
      apiConnected = false;
    }

    if (sequence === searchSequence) showSearchResults(query, animalItems.slice(0, 8), zoneItems.slice(0, 5));
  }

  const searchInput = document.getElementById('globalSearch');
  if (searchInput) {
    searchInput.addEventListener('input', (event) => {
      event.stopImmediatePropagation();
      const query = searchInput.value.trim();
      window.clearTimeout(searchTimer);
      if (!query) {
        searchSequence += 1;
        hideSearchResults();
        return;
      }
      const sequence = ++searchSequence;
      searchTimer = window.setTimeout(() => search(query, sequence), 160);
    }, true);

    searchInput.addEventListener('keydown', (event) => {
      const firstResult = document.querySelector('#searchResults .search-result');
      if (event.key === 'ArrowDown' && firstResult) {
        event.preventDefault();
        firstResult.focus();
      } else if (event.key === 'Enter' && firstResult) {
        event.preventDefault();
        firstResult.click();
      } else if (event.key === 'Escape') {
        hideSearchResults();
      }
    });

    document.addEventListener('click', (event) => {
      const option = event.target.closest('#searchResults .search-result');
      if (option) {
        const navPage = option.dataset.kind === 'zone' ? 'map' : 'dashboard';
        const navItem = document.querySelector(`.nav-item[data-page="${navPage}"]`)
          || document.querySelector('.nav-item[data-page="animals"]');
        const item = searchItems.get(`${option.dataset.kind}:${option.dataset.id}`);
        if (option.dataset.kind === 'animal') {
          if (item && !animals.some((animal) => animal.id === item.id)) {
            animals = [...animals, item];
          }
          selectAnimal(option.dataset.id);
        }
        navItem?.click();
        if (option.dataset.kind === 'zone' && item) {
          window.setTimeout(() => {
            if (mapFull) mapFull.setView(item.center, 15);
          }, 250);
        }
        hideSearchResults();
        return;
      }
      if (!searchInput.parentElement.contains(event.target)) hideSearchResults();
    }, true);
  }

  async function submitJson(path, payload, successMessage) {
    try {
      await request(path, { method: 'POST', body: JSON.stringify(payload) });
      await refreshAll();
      showToast(successMessage, 'success');
    } catch (error) {
      showError(error);
    }
  }

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;

    const id = button.id;
    if (id === 'submitAddAnimal') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payload = {
        species: document.getElementById('newSpecies').value,
        name: document.getElementById('newName').value.trim(),
        breed: document.getElementById('newBreed').value.trim(),
        gender: document.getElementById('newGender').value,
        age: Number(document.getElementById('newAge').value),
        weight: Number(document.getElementById('newWeight').value),
        zoneId: document.getElementById('newZone').value,
      };
      try {
        const animal = await request('/animals', { method: 'POST', body: JSON.stringify(payload) });
        closeModal('addAnimalModal');
        document.getElementById('addAnimalForm').reset();
        await refreshAll();
        selectAnimal(animal.id);
        showToast(`Added ${animal.id}`, 'success');
      } catch (error) {
        showError(error);
      }
      return;
    }

    if (id === 'submitIncident') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payload = {
        type: document.getElementById('incType').value,
        animal: document.getElementById('incAnimal').value || null,
        zoneId: document.getElementById('incZone').value,
        description: document.getElementById('incDesc').value.trim(),
      };
      await submitJson('/incidents', payload, 'Incident reported');
      closeModal('incidentModal');
      document.getElementById('incidentForm').reset();
      return;
    }

    if (id === 'submitTask') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payload = {
        title: document.getElementById('taskTitle').value.trim(),
        zone: document.getElementById('taskZone').value,
        priority: document.getElementById('taskPriority').value,
        due: document.getElementById('taskDue').value.trim(),
      };
      await submitJson('/tasks', payload, 'Task added');
      closeModal('taskModal');
      document.getElementById('taskForm').reset();
      return;
    }

    if (id === 'submitDevice') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payload = {
        id: document.getElementById('devId').value.trim(),
        animal: document.getElementById('devAnimal').value || null,
        type: document.getElementById('devType').value,
      };
      await submitJson('/devices', payload, `Device ${payload.id} added`);
      closeModal('deviceModal');
      document.getElementById('deviceForm').reset();
      return;
    }

    if (id === 'submitUser') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const payload = {
        name: document.getElementById('newUserName').value.trim(),
        email: document.getElementById('newUserEmail').value.trim(),
        role: document.getElementById('newUserRole').value,
      };
      await submitJson('/users', payload, `User ${payload.name} added`);
      closeModal('userModal');
      document.getElementById('userForm').reset();
      return;
    }

    if (id === 'submitZone') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const north = Number(document.getElementById('zoneNorth').value);
      const south = Number(document.getElementById('zoneSouth').value);
      const east = Number(document.getElementById('zoneEast').value);
      const west = Number(document.getElementById('zoneWest').value);
      const name = document.getElementById('zoneName').value.trim();
      const payload = {
        name,
        color: document.getElementById('zoneColor').value,
        center: { lat: (north + south) / 2, lng: (east + west) / 2 },
        bounds: [[south, west], [north, east]],
      };
      await submitJson('/zones', payload, `Zone "${name}" added`);
      closeModal('zoneModal');
      document.getElementById('zoneName').value = '';
      return;
    }

    if (id === 'resolveIncidentBtn') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!currentIncidentId) return;
      try {
        await request(`/incidents/${encodeURIComponent(currentIncidentId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'Resolved' }),
        });
        closeModal('incidentDetailModal');
        await refreshAll();
        showToast(`${currentIncidentId} resolved`, 'success');
      } catch (error) {
        showError(error);
      }
      return;
    }

    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const task = tasks.find((item) => String(item.id) === toggle.dataset.toggle);
      if (!task) return;
      try {
        await request(`/tasks/${encodeURIComponent(task.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ done: !task.done }),
        });
        await refreshAll();
      } catch (error) {
        showError(error);
      }
      return;
    }

    if (id === 'toggleSim') {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        const state = await request('/simulation', {
          method: 'PATCH',
          body: JSON.stringify({ running: !simulationRunning }),
        });
        setSimulationStatus(state.running);
        showToast(`Simulation ${state.running ? 'resumed' : 'paused'}`, state.running ? 'success' : 'warning');
      } catch (error) {
        showError(error);
      }
      return;
    }

    if (id === 'runQueryBtn') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const endpoint = document.getElementById('explorerEndpoint').value;
      const output = document.getElementById('explorerOutput');
      const status = document.getElementById('explorerStatus');
      try {
        const startedAt = performance.now();
        const data = await request(endpoint.replace(/^\/api/, ''));
        output.textContent = JSON.stringify(data, null, 2);
        status.textContent = `200 OK · ${Math.round(performance.now() - startedAt)}ms`;
        status.style.color = '#4ade80';
      } catch (error) {
        output.textContent = JSON.stringify({ error: error.message }, null, 2);
        status.textContent = `${error.status || 500} ERROR`;
        status.style.color = '#ef4444';
      }
    }
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    refreshAll().catch((error) => {
      apiConnected = false;
      console.warn('WIS API unavailable; showing local prototype data:', error);
    });
    window.setInterval(refreshLiveData, refreshIntervalMs);
  }, { once: true });
})();
