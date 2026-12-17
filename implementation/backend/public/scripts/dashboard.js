// ============================================================
  //  WILDLIFE HAVEN — Complete working prototype
  // ============================================================

  const WIS_INITIAL_STATE = window.WIS_INITIAL_STATE || {};
  const CENTER = WIS_INITIAL_STATE.center || [33.6844, 73.0479];
  const zoneLayersByMap = new WeakMap();
  let ZONES = WIS_INITIAL_STATE.zones || [];
  let zoneOverviewSignature = '';
  const INITIAL_ANIMALS = WIS_INITIAL_STATE.animals || [];
  let mobileTrackers = WIS_INITIAL_STATE.mobileTrackers || [];

  let animals = JSON.parse(JSON.stringify(INITIAL_ANIMALS));
  const ANIMAL_ICONS = {
    'Punjab Urial': '🐏',
    Markhor: '🐐',
    'Snow Leopard': '🐆',
    'Himalayan Brown Bear': '🐻',
    'Sindh Ibex': '🐐',
    Chinkara: '🦌',
  };
  const ANIMAL_ICON_ASSETS = {
    'Punjab Urial': '1f40f',
    Markhor: '1f410',
    'Snow Leopard': '1f406',
    'Himalayan Brown Bear': '1f43b',
    'Sindh Ibex': '1f410',
    Chinkara: '1f98c',
  };
  const ANIMAL_COLORS = {
    'Punjab Urial': '#d6a64f',
    Markhor: '#f08c46',
    'Snow Leopard': '#74c0d8',
    'Himalayan Brown Bear': '#b59a79',
    'Sindh Ibex': '#d98974',
    Chinkara: '#9abf65',
  };

  const ROLES = {
    admin: {
      name: 'Admin', fullName: 'Admin User', email: 'admin@wildlifehaven.org', initials: 'AD', avatarClass: 'admin',
      pages: [
        { id: 'dashboard',    icon: 'fa-home', label: 'Dashboard' },
        { id: 'animals',      icon: 'fa-paw', label: 'Animals' },
        { id: 'map',          icon: 'fa-map', label: 'Map & Habitat' },
        { id: 'incidents',    icon: 'fa-exclamation-triangle', label: 'Incidents & Alerts' },
        { id: 'reports',      icon: 'fa-file-alt', label: 'Reports' },
        { id: 'devices',      icon: 'fa-microchip', label: 'Devices & Sensors' },
        { id: 'users',        icon: 'fa-users', label: 'Users & Roles' },
        { id: 'integrations', icon: 'fa-plug', label: 'API & Integrations' },
        { id: 'settings',     icon: 'fa-cog', label: 'Settings' },
      ],
      defaultPage: 'dashboard', showSpecies: true,
    },
    researcher: {
      name: 'Researcher', fullName: 'Dr. Sarah Chen', email: 's.chen@research.org', initials: 'SC', avatarClass: 'researcher',
      pages: [
        { id: 'api',      icon: 'fa-flask', label: 'Researcher API' },
        { id: 'animals',  icon: 'fa-paw', label: 'Dataset Explorer' },
        { id: 'map',      icon: 'fa-map', label: 'Habitat Map' },
        { id: 'reports',  icon: 'fa-chart-bar', label: 'Analytics' },
      ],
      defaultPage: 'api', showSpecies: false,
    },
    dataentry: {
      name: 'Data Entry Operator', fullName: 'Ranger Ahmed', email: 'a.ranger@wildlifehaven.org', initials: 'DE', avatarClass: 'dataentry',
      pages: [
        { id: 'dashboard', icon: 'fa-home', label: 'Dashboard' },
        { id: 'animals',   icon: 'fa-paw', label: 'Animal Records' },
        { id: 'map',       icon: 'fa-map', label: 'Live Map' },
        { id: 'tasks',     icon: 'fa-list-check', label: 'Field Tasks' },
        { id: 'incidents', icon: 'fa-exclamation-triangle', label: 'Incidents' },
      ],
      defaultPage: 'animals', showSpecies: false,
    },
    government: {
      name: 'Government Official', fullName: 'Government Official', email: 'official@wildlifehaven.org', initials: 'GO', avatarClass: 'government',
      pages: [
        { id: 'dashboard', icon: 'fa-home', label: 'Dashboard' },
        { id: 'animals', icon: 'fa-search', label: 'Search Records' },
        { id: 'map', icon: 'fa-map', label: 'Habitat Map' },
        { id: 'reports', icon: 'fa-chart-bar', label: 'Reports' },
      ],
      defaultPage: 'dashboard', showSpecies: false,
    },
    developer: {
      name: 'Developer', fullName: 'API Developer', email: 'developer@wildlifehaven.org', initials: 'DV', avatarClass: 'developer',
      pages: [
        { id: 'api', icon: 'fa-code', label: 'Public API' },
        { id: 'animals', icon: 'fa-database', label: 'Dataset Explorer' },
      ],
      defaultPage: 'api', showSpecies: false,
    },
  };

  let currentRole = 'admin';
  let selectedAnimalId = 'MARK-001';
  let map, mapFull, mapPatrol, mapFullscreen, historyMiniMap;
  let drawMode = false;
  let drawnPoints = [];
  let drawnPolyline = null;
  let patrolPoints = [];
  let patrolPolyline = null;
  let currentIncidentId = null;
  let routePlaybackInterval = null;
  let playbackMarker = null;
  let animalTrails = {};
  let animalRefreshErrorShown = false;
  let animalRefreshDelay = 2000;
  let mobileGpsRefreshErrorShown = false;
  let mobileGpsRefreshDelay = 2000;
  const mobileGpsMarkers = new WeakMap();
  const previousTrackerFixes = new Map();
  const gpsMovementHistory = [];

  animals.forEach(a => {
    animalTrails[a.id] = [{ lat: a.lat, lng: a.lng, time: Date.now(), activity: a.behavior }];
  });

  let incidents = WIS_INITIAL_STATE.incidents || [];

  let tasks = WIS_INITIAL_STATE.tasks || [];

  let devices = WIS_INITIAL_STATE.devices || [];

  let users = WIS_INITIAL_STATE.users || [];

  // ---------- MAPS ----------
  function initLeafletMap(elementId, options = {}) {
    const el = document.getElementById(elementId);
    if (!el) return null;
    const m = L.map(elementId, { center: CENTER, zoom: options.zoom || 14, zoomControl: false, attributionControl: true, preferCanvas: true });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      tileSize: 256,
      attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    }).addTo(m);
    L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      opacity: 0.9,
      attribution: 'Labels &copy; Esri',
    }).addTo(m);
    return m;
  }

  function addZoneRectangles(m) {
    if (!m) return;
    const previousLayer = zoneLayersByMap.get(m);
    if (previousLayer) m.removeLayer(previousLayer);
    const zoneLayer = L.layerGroup().addTo(m);
    zoneLayersByMap.set(m, zoneLayer);
    ZONES.forEach(z => {
      L.rectangle(z.bounds, { color: z.color, weight: 2, opacity: 0.85, fillColor: z.color, fillOpacity: 0.08, interactive: false }).addTo(zoneLayer);
      L.marker(z.center, {
        icon: L.divIcon({
          className: 'zone-label',
          html: `<div style="background:rgba(11,17,21,0.85);color:#e0e7ee;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700;white-space:nowrap;border:1px solid ${z.color};backdrop-filter:blur(8px);">${z.name}</div>`,
          iconSize: [100, 20], iconAnchor: [50, 10],
        }),
        interactive: false,
      }).addTo(zoneLayer);
    });
  }

  function fitAllAnimals(m) {
    if (!m || animals.length === 0) return;
    const bounds = L.latLngBounds(animals.map(a => [a.lat, a.lng]));
    m.fitBounds(bounds, { padding: [90, 90], maxZoom: 13 });
  }

  function getTrackerStatus(tracker) {
    if (!tracker.location) return 'waiting';
    const lastSeen = Date.parse(tracker.location.receivedAt || tracker.location.timestamp);
    return Number.isFinite(lastSeen) && Date.now() - lastSeen <= 15_000 ? 'online' : 'stale';
  }

  function formatTrackerTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'time unavailable';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function renderMobileTrackerCards() {
    const container = document.getElementById('mobileTrackerCards');
    if (container) {
      container.innerHTML = mobileTrackers.map((tracker) => {
        const status = getTrackerStatus(tracker);
        const location = tracker.location;
        const coordinates = location
          ? `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`
          : 'Waiting for first GPS fix';
        const metadata = location
          ? `${Number.isFinite(location.accuracy) ? `±${location.accuracy.toFixed(1)} m accuracy` : 'Accuracy unavailable'} · ${formatTrackerTime(location.receivedAt || location.timestamp)}`
          : 'No location received';
        const speed = Number.isFinite(tracker.speedMps)
          ? `Speed ${tracker.speedMps.toFixed(1)} m/s`
          : 'Speed —';
        return `
          <article class="tracker-card" style="--tracker-color:${tracker.color}">
            <div class="tracker-photo-wrap">
              <img class="tracker-photo" src="${tracker.image}" alt="${tracker.imageAlt}" loading="lazy" referrerpolicy="no-referrer">
              <span class="tracker-photo-fallback" hidden><i class="fas ${tracker.icon}" aria-hidden="true"></i></span>
              <span class="tracker-status ${status}"><span></span>${status === 'online' ? 'Live' : status === 'stale' ? 'Stale' : 'Waiting'}</span>
            </div>
            <div class="tracker-card-body">
              <div class="tracker-card-heading"><div><h4>${tracker.name}</h4><span>${tracker.species} · ${tracker.breed}</span></div><i class="fas ${tracker.icon} tracker-species-icon" aria-hidden="true"></i></div>
              <div class="tracker-reading"><i class="fas fa-location-dot" aria-hidden="true"></i><span>${coordinates}</span></div>
              <div class="tracker-reading tracker-reading-meta"><i class="fas fa-crosshairs" aria-hidden="true"></i><span>${metadata}</span></div>
              <div class="tracker-card-footer"><span class="tracker-speed">${speed}</span><button type="button" class="filter-btn" data-focus-tracker="${tracker.deviceId}" ${location ? '' : 'disabled'}><i class="fas fa-map-marker-alt" aria-hidden="true"></i> Locate</button></div>
            </div>
          </article>`;
      }).join('');
    }

    const liveCount = mobileTrackers.filter((tracker) => getTrackerStatus(tracker) === 'online').length;
    const staleCount = mobileTrackers.filter((tracker) => getTrackerStatus(tracker) === 'stale').length;
    const waitingCount = mobileTrackers.length - liveCount - staleCount;
    const summary = `${liveCount} live · ${staleCount} stale · ${waitingCount} waiting`;
    document.querySelectorAll('#mobileGpsMapSummary, #mobileGpsFullMapSummary').forEach((element) => {
      element.textContent = summary;
    });
  }

  function updateMobileGpsMarker(m) {
    if (!m) return;
    let markers = mobileGpsMarkers.get(m);
    if (!markers) {
      markers = new Map();
      mobileGpsMarkers.set(m, markers);
    }

    const activeIds = new Set();
    mobileTrackers.forEach((tracker) => {
      if (!tracker.location) return;
      activeIds.add(tracker.deviceId);
      const position = [tracker.location.latitude, tracker.location.longitude];
      let marker = markers.get(tracker.deviceId);
      if (!marker) {
        const html = `<div class="mobile-gps-marker" style="--tracker-color:${tracker.color}"><span class="mobile-gps-marker-photo"><img src="${tracker.image}" alt=""><i class="fas ${tracker.icon}" aria-hidden="true" hidden></i></span><span class="mobile-gps-marker-label">${tracker.name} · ${tracker.species}</span></div>`;
        marker = L.marker(position, {
          alt: `${tracker.species} GPS location`,
          icon: L.divIcon({
            className: 'mobile-gps-leaflet-icon',
            html,
            iconSize: [110, 82],
            iconAnchor: [55, 74],
          }),
          riseOnHover: true,
          title: `${tracker.name} · ${tracker.deviceId}`,
          zIndexOffset: 1000,
        }).addTo(m);
        marker.bindTooltip('', { direction: 'top', offset: [0, -8] });
        markers.set(tracker.deviceId, marker);
      } else {
        marker.setLatLng(position);
      }

      const accuracy = Number.isFinite(tracker.location.accuracy)
        ? `±${tracker.location.accuracy.toFixed(1)} m`
        : 'Accuracy unavailable';
      marker.setTooltipContent(
        `${tracker.name} (${tracker.species}) · ${tracker.location.latitude.toFixed(6)}, ${tracker.location.longitude.toFixed(6)} · ${accuracy}`,
      );
    });

    markers.forEach((marker, deviceId) => {
      if (!activeIds.has(deviceId)) {
        m.removeLayer(marker);
        markers.delete(deviceId);
      }
    });
  }

  function updateAllMobileGpsMarkers() {
    updateMobileGpsMarker(map);
    updateMobileGpsMarker(mapFull);
    updateMobileGpsMarker(mapFullscreen);
  }

  function focusMobileTracker(deviceId) {
    const tracker = mobileTrackers.find((entry) => entry.deviceId === deviceId);
    if (!tracker || !tracker.location) {
      showToast('Waiting for this phone to send a GPS fix.', 'info');
      return;
    }

    const mapPage = document.getElementById('page-map');
    if (mapPage && !mapPage.classList.contains('active')) {
      document.querySelector('.nav-item[data-page="map"]')?.click();
      window.setTimeout(() => focusMobileTrackerOnMap(tracker, mapFull), 250);
      return;
    }
    const targetMap = mapPage?.classList.contains('active') ? mapFull : map;
    focusMobileTrackerOnMap(tracker, targetMap);
  }

  function focusMobileTrackerOnMap(tracker, targetMap) {
    if (!targetMap) {
      showToast('The map is not ready yet.', 'warning');
      return;
    }
    targetMap.setView(
      [tracker.location.latitude, tracker.location.longitude],
      Math.max(targetMap.getZoom(), 15),
    );
    showToast(`Centered on ${tracker.name}'s GPS location.`, 'info');
  }

  // ---------- MARKERS ----------
  function animalIconMarkup(species, className) {
    const emoji = ANIMAL_ICONS[species] || '🐾';
    const asset = ANIMAL_ICON_ASSETS[species];
    if (!asset) return emoji;
    return `<img class="${className}" src="https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${asset}.svg" alt="${emoji}">`;
  }

  document.addEventListener('error', (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    if (image.classList.contains('species-icon')) image.replaceWith(document.createTextNode(image.alt));
    if (image.classList.contains('tracker-photo')) {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    }
    if (image.closest('.mobile-gps-marker-photo')) {
      image.hidden = true;
      image.nextElementSibling.hidden = false;
    }
  }, true);

  function renderAnimalMarkers(containerId, m) {
    const container = document.getElementById(containerId);
    if (!container || !m) return;
    container.innerHTML = '';
    animals.forEach(a => {
      const marker = document.createElement('div');
      marker.className = 'animal-marker' + (a.id === selectedAnimalId ? ' selected' : '');
      marker.id = containerId + '-' + a.id;
      marker.dataset.animalId = a.id;
      marker.dataset.behavior = a.behavior;
      marker.dataset.species = a.species;
      marker.setAttribute('role', 'button');
      marker.setAttribute('tabindex', '0');
      marker.setAttribute('aria-label', `${a.species}, ${a.id}, ${a.behavior.toLowerCase()}`);
      const healthClass = a.health.toLowerCase();
      const color = ANIMAL_COLORS[a.species] || '#94a3b8';
      const zone = ZONES.find(z => z.id === a.zoneId);
      marker.innerHTML = `
        <div class="animal-tooltip">
          <div class="tooltip-header"><span class="health-dot" style="background:${a.health === 'HEALTHY' ? '#4ade80' : a.health === 'WARNING' ? '#f97316' : '#ef4444'}"></span>${a.id} · ${a.name}</div>
          <div class="tooltip-row"><span class="label">Species</span><span class="value">${a.species} · ${a.breed}</span></div>
          <div class="tooltip-row"><span class="label">Zone</span><span class="value">${zone ? zone.name : '—'}</span></div>
          <div class="tooltip-row"><span class="label">Health</span><span class="value" data-field="health" style="color:${a.health === 'HEALTHY' ? '#4ade80' : a.health === 'WARNING' ? '#f97316' : '#ef4444'}">${a.health}</span></div>
          <div class="tooltip-row"><span class="label">Activity</span><span class="value" data-field="activity">${a.behavior.replace('_',' ')}</span></div>
          <div class="tooltip-row"><span class="label">Speed</span><span class="value" data-field="speed">${a.speed.toFixed(1)} m/s</span></div>
          <div class="tooltip-row"><span class="label">Temp</span><span class="value" data-field="temp">${a.temp.toFixed(1)}°C</span></div>
          <div class="tooltip-row"><span class="label">Heart Rate</span><span class="value" data-field="hr">${Math.round(a.hr)} bpm</span></div>
          <div class="tooltip-hint">Click to view full details</div>
        </div>
        <div class="animal-label ${healthClass}"><span class="dot"></span>${a.id}</div>
        <div class="animal-sprite-wrap"><span class="animal-sprite" role="img" aria-label="${a.species}" style="--species-color:${color}">${animalIconMarkup(a.species, 'species-icon')}</span></div>
      `;
      marker.addEventListener('click', (e) => { e.stopPropagation(); selectAnimal(a.id); });
      marker.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectAnimal(a.id);
        }
      });
      container.appendChild(marker);
    });
    updateMarkerPositions(m, containerId);
  }

  function updateMarkerPositions(m, containerId) {
    if (!m) return;
    const container = document.getElementById(containerId);
    if (!container) return;
    const showZoneLabels = m.getZoom() >= 9;
    m.getContainer().querySelectorAll('.zone-label').forEach((label) => {
      label.style.opacity = showZoneLabels ? '1' : '0';
    });
    animals.forEach(a => {
      const el = document.getElementById(containerId + '-' + a.id);
      if (!el) return;
      const point = m.latLngToContainerPoint([a.lat, a.lng]);
      el.style.left = point.x + 'px';
      el.style.top = point.y + 'px';
      el.dataset.behavior = a.behavior;
      el.setAttribute('aria-label', `${a.species}, ${a.id}, ${a.behavior.toLowerCase()}`);
      const activity = el.querySelector('[data-field="activity"]');
      const speed = el.querySelector('[data-field="speed"]');
      const temperature = el.querySelector('[data-field="temp"]');
      const heartRate = el.querySelector('[data-field="hr"]');
      if (activity) activity.textContent = a.behavior.replaceAll('_', ' ');
      if (speed) speed.textContent = `${a.speed.toFixed(1)} m/s`;
      if (temperature) temperature.textContent = `${a.temp.toFixed(1)}°C`;
      if (heartRate) heartRate.textContent = `${Math.round(a.hr)} bpm`;
    });
  }

  function updateAllMarkers() {
    if (map) updateMarkerPositions(map, 'animalMarkers');
    if (mapFull) updateMarkerPositions(mapFull, 'animalMarkersFull');
    if (mapFullscreen) updateMarkerPositions(mapFullscreen, 'animalMarkersFullscreen');
  }

  // ---------- SELECT ANIMAL ----------
  function selectAnimal(id) {
    selectedAnimalId = id;
    const a = animals.find(an => an.id === id);
    if (!a) return;
    document.querySelectorAll('.animal-marker').forEach(mk => mk.classList.toggle('selected', mk.dataset.animalId === id));
    const zone = ZONES.find(z => z.id === a.zoneId);
    const healthLabel = a.health.charAt(0) + a.health.slice(1).toLowerCase();
    document.getElementById('panelAnimalId').textContent = a.id;
    document.getElementById('panelHealthBadge').textContent = healthLabel;
    document.getElementById('panelHealthBadge').className = 'health-badge ' + a.health.toLowerCase();
    document.getElementById('panelAnimalSub').textContent = `${a.breed} · ${a.gender} · ${a.age} years`;
    const animalIcon = document.getElementById('panelAnimalImg');
    animalIcon.innerHTML = animalIconMarkup(a.species, 'species-icon');
    animalIcon.style.setProperty('--species-color', ANIMAL_COLORS[a.species] || '#94a3b8');
    animalIcon.setAttribute('aria-label', a.species);
    document.getElementById('infoSpecies').textContent = a.species;
    document.getElementById('infoBreed').textContent = a.breed;
    document.getElementById('infoGender').textContent = a.gender;
    document.getElementById('infoAge').textContent = a.age + ' years';
    document.getElementById('infoWeight').textContent = a.weight + ' kg';
    document.getElementById('infoZone').textContent = zone ? zone.name : '—';
    document.getElementById('infoTagId').textContent = a.id;
    document.getElementById('vitalHealth').textContent = healthLabel;
    document.getElementById('vitalHealth').style.color = a.health === 'HEALTHY' ? '#4ade80' : a.health === 'WARNING' ? '#f97316' : '#ef4444';
    document.getElementById('vitalActivity').textContent = a.behavior.replace('_', ' ').charAt(0) + a.behavior.replace('_', ' ').slice(1).toLowerCase();
    document.getElementById('vitalTemp').innerHTML = `${a.temp.toFixed(1)}<small>°C</small>`;
    document.getElementById('vitalHR').innerHTML = `${Math.round(a.hr)}<small>bpm</small>`;
    const score = Math.max(0, Math.min(100, Math.round(100 - (a.temp > 39.5 ? (a.temp - 39.5) * 40 : 0) - (a.hr > 100 ? (a.hr - 100) * 0.3 : 0))));
    document.getElementById('healthScore').innerHTML = `${score}<small>%</small>`;
    document.getElementById('locZone').textContent = zone ? zone.name : '—';
    document.getElementById('locCoords').textContent = `${a.lat.toFixed(4)}, ${a.lng.toFixed(4)}`;
    const trailEl = document.getElementById('locTrail');
    trailEl.replaceChildren();
    const recentPositions = (animalTrails[id] || []).slice(-5).reverse();
    if (!recentPositions.length) {
      trailEl.textContent = 'Waiting for recorded positions.';
    } else {
      recentPositions.forEach((point) => {
        const row = document.createElement('div');
        row.style.cssText = 'padding:0.4rem 0; border-bottom:1px solid #141f26; color:#94a3b8; display:flex; justify-content:space-between; gap:0.5rem;';
        const time = document.createElement('span');
        const date = new Date(point.time);
        time.textContent = Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const coordinates = document.createElement('span');
        coordinates.textContent = `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;
        row.append(time, coordinates);
        trailEl.appendChild(row);
      });
    }
    if (document.getElementById('ptab-history').style.display !== 'none') renderAnimalHistory(id);
  }

  function renderAnimalHistory(animalId) {
    const a = animals.find(an => an.id === animalId);
    if (!a) return;
    const trail = animalTrails[animalId] || [];
    const distance = trail.reduce((sum, point, index) => {
      if (index === 0) return sum;
      const previous = trail[index - 1];
      const northKm = (point.lat - previous.lat) * 111.32;
      const eastKm = (point.lng - previous.lng) * 111.32 * Math.cos(point.lat * Math.PI / 180);
      return sum + Math.hypot(northKm, eastKm);
    }, 0);
    document.getElementById('historyStats').innerHTML = `
      <div class="vital-card"><div class="vital-label">Distance</div><div class="vital-value" style="font-size:0.9rem;">${distance.toFixed(2)}<small>km</small></div></div>
      <div class="vital-card"><div class="vital-label">Points</div><div class="vital-value" style="font-size:0.9rem;">${trail.length}</div></div>
    `;
    setTimeout(() => {
      if (historyMiniMap) historyMiniMap.remove();
      historyMiniMap = L.map('historyMap', { zoomControl: false, attributionControl: false, preferCanvas: true });
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }).addTo(historyMiniMap);
      if (trail.length > 1) {
        const path = trail.map(p => [p.lat, p.lng]);
        L.polyline(path, { color: '#4ade80', weight: 2, opacity: 0.9, dashArray: '5, 5' }).addTo(historyMiniMap);
        L.circleMarker(path[0], { radius: 5, fillColor: '#3b82f6', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(historyMiniMap);
        L.circleMarker(path[path.length-1], { radius: 5, fillColor: '#4ade80', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(historyMiniMap);
        historyMiniMap.fitBounds(L.latLngBounds(path), { padding: [10, 10] });
      } else {
        historyMiniMap.setView([a.lat, a.lng], 15);
      }
    }, 100);
    const timeline = document.getElementById('historyTimeline');
    timeline.replaceChildren();
    trail.slice(-8).reverse().forEach((point) => {
      const item = document.createElement('div');
      item.className = 'history-item';
      const time = document.createElement('span');
      time.className = 'time';
      const date = new Date(point.time);
      time.textContent = Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const activity = document.createElement('span');
      activity.className = 'action';
      activity.textContent = (point.activity || a.behavior).replaceAll('_', ' ');
      item.append(time, activity);
      timeline.appendChild(item);
    });
    if (!trail.length) timeline.textContent = 'No movement history recorded yet.';
  }

  // ---------- SIDEBAR ----------
  function renderSidebarForRole() {
    const role = ROLES[currentRole];
    const mainNav = document.getElementById('navItemsMain');
    mainNav.innerHTML = role.pages.map(p => `<div class="nav-item" data-page="${p.id}"><i class="fas ${p.icon}"></i> <span>${p.label}</span></div>`).join('');
    mainNav.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        mainNav.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        const target = document.getElementById('page-' + page);
        if (target) target.classList.add('active');

        if (page === 'dashboard' && map) setTimeout(() => { map.invalidateSize(); updateMarkerPositions(map, 'animalMarkers'); }, 100);
        if (page === 'map') {
          if (mapFull) setTimeout(() => { mapFull.invalidateSize(); fitAllAnimals(mapFull); updateMarkerPositions(mapFull, 'animalMarkersFull'); }, 100);
          else setTimeout(initFullMap, 100);
        }
        if (page === 'patrol') {
          if (mapPatrol) setTimeout(() => mapPatrol.invalidateSize(), 100);
          else setTimeout(initPatrolMap, 100);
        }
        if (page === 'animals') {
          const activeFilter = document.querySelector('.filter-btn[data-filter].active');
          renderAnimalsTable(activeFilter ? activeFilter.dataset.filter : 'all');
        }
        if (page === 'incidents') renderIncidentsTable();
        if (page === 'reports') {
          window.setTimeout(() => {
            [speciesChartInst, healthDistChartInst, zonePopChartInst, activityChartInst, mobileMovementChartInst]
              .forEach((chart) => chart?.resize());
          }, 100);
        }
        if (page === 'devices') renderDevicesTable();
        if (page === 'users') renderUsersTable();
        if (page === 'integrations') { renderApiKeys(); renderWebhookEvents(); if (!apiUsageChartInst) initApiUsageChart(); }
      });
    });
    document.getElementById('speciesNavSection').style.display = role.showSpecies ? 'block' : 'none';
    document.getElementById('navMainTitle').textContent = role.name === 'Researcher' ? 'Research Tools' : role.name === 'Developer' ? 'API Tools' : role.name === 'Data Entry Operator' ? 'Data Entry' : role.name === 'Government Official' ? 'Public Records' : 'Main';
  }

  function switchRole(roleId) {
    currentRole = roleId;
    const role = ROLES[roleId];
    document.getElementById('topAvatar').textContent = role.initials;
    document.getElementById('topAvatar').className = 'user-avatar ' + role.avatarClass;
    document.getElementById('topUserName').textContent = role.name;
    document.getElementById('topUserRole').textContent = role.fullName;
    document.getElementById('ddAvatar').textContent = role.initials;
    document.getElementById('ddAvatar').className = 'user-avatar ' + role.avatarClass;
    document.getElementById('ddName').textContent = role.fullName;
    document.getElementById('ddEmail').textContent = role.email;
    document.querySelectorAll('.role-option').forEach(opt => opt.classList.toggle('active', opt.dataset.role === roleId));
    renderSidebarForRole();
    const defaultNavItem = document.querySelector(`.nav-item[data-page="${role.defaultPage}"]`);
    if (defaultNavItem) defaultNavItem.click();
    document.getElementById('profileDropdown').classList.remove('open');
    document.getElementById('userProfileBtn').classList.remove('open');
    showToast(`Switched to ${role.name} view`, 'success');
  }

  // ---------- TABLES ----------
  function renderAnimalsTable(filter = 'all') {
    const tbody = document.getElementById('animalsTableBody');
    if (!tbody) return;
    const filtered = filter === 'all' ? animals : animals.filter(a => a.species === filter);
    const zoneNames = {};
    ZONES.forEach(z => zoneNames[z.id] = z.name);
    tbody.innerHTML = filtered.map(a => `
      <tr data-id="${a.id}">
        <td><strong style="color:#4ade80;">${a.id}</strong></td>
        <td>${a.species}</td><td>${a.name}</td><td>${zoneNames[a.zoneId] || '—'}</td>
        <td><span class="status-pill ${a.health.toLowerCase()}"><span class="dot"></span>${a.health}</span></td>
        <td>${a.behavior.replace('_', ' ')}</td>
        <td>${a.temp.toFixed(1)}°C</td><td>${Math.round(a.hr)} bpm</td>
      </tr>
    `).join('');
    tbody.querySelectorAll('tr').forEach(row => {
      row.addEventListener('click', () => {
        selectAnimal(row.dataset.id);
        const dash = document.querySelector('.nav-item[data-page="dashboard"]');
        if (dash) dash.click();
      });
    });
  }

  function renderIncidentsTable() {
    const tbody = document.getElementById('incidentsTableBody');
    if (!tbody) return;
    tbody.innerHTML = incidents.map(inc => `
      <tr>
        <td><strong>${inc.id}</strong></td><td>${inc.type}</td><td>${inc.animal}</td><td>${inc.zone}</td><td>${inc.time}</td>
        <td><span class="status-pill ${inc.status === 'Open' ? 'warning' : 'healthy'}"><span class="dot"></span>${inc.status}</span></td>
        <td><button class="filter-btn" style="padding:0.3rem 0.6rem; font-size:0.7rem;" data-view="${inc.id}"><i class="fas fa-eye"></i> View</button></td>
      </tr>
    `).join('');
    tbody.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); openIncidentDetail(btn.dataset.view); });
    });
  }

  function renderRecentIncidents() {
    const container = document.getElementById('recentIncidentList');
    if (!container) return;
    container.replaceChildren();
    const recent = incidents.slice(0, 4);
    if (!recent.length) {
      const empty = document.createElement('div');
      empty.className = 'incident-preview-empty';
      empty.textContent = 'No incidents have been reported.';
      container.appendChild(empty);
      return;
    }

    recent.forEach((incident) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'incident-preview-item';
      item.addEventListener('click', () => openIncidentDetail(incident.id));
      const icon = document.createElement('span');
      icon.className = 'incident-preview-icon';
      icon.innerHTML = '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>';
      const copy = document.createElement('span');
      copy.className = 'incident-preview-copy';
      const title = document.createElement('strong');
      title.textContent = `${incident.id} · ${incident.type}`;
      const details = document.createElement('span');
      details.textContent = `${incident.animal || 'No animal'} · ${incident.zone || 'Location unavailable'} · ${incident.time || '—'}`;
      copy.append(title, details);
      const status = document.createElement('span');
      status.className = `status-pill ${incident.status === 'Open' ? 'warning' : 'healthy'}`;
      status.textContent = incident.status;
      item.append(icon, copy, status);
      container.appendChild(item);
    });
  }

  function renderDevicesTable() {
    const tbody = document.getElementById('devicesTableBody');
    if (!tbody) return;
    tbody.innerHTML = devices.map(d => {
      const batteryColor = d.battery > 60 ? '#4ade80' : d.battery > 30 ? '#f97316' : '#ef4444';
      const statusClass = d.status === 'Online' ? 'healthy' : d.status === 'Warning' ? 'warning' : 'critical';
      return `
        <tr>
          <td><strong>${d.id}</strong></td>
          <td>${d.animal}</td>
          <td>${d.type}</td>
          <td>${d.battery}%<div class="battery-bar"><div class="battery-fill" style="width:${d.battery}%; background:${batteryColor};"></div></div></td>
          <td>${d.signal}</td>
          <td><span class="status-pill ${statusClass}"><span class="dot"></span>${d.status}</span></td>
          <td>${d.lastSeen}</td>
          <td><button class="filter-btn" style="padding:0.3rem 0.6rem; font-size:0.7rem;" data-device="${d.id}"><i class="fas fa-cog"></i></button></td>
        </tr>
      `;
    }).join('');
    tbody.querySelectorAll('[data-device]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showToast(`Device settings for ${btn.dataset.device}`, 'info');
      });
    });
  }

  function renderUsersTable() {
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    tbody.innerHTML = users.map(u => `
      <tr>
        <td><strong>${u.name}</strong></td>
        <td>${u.email}</td>
        <td>${u.role}</td>
        <td><span class="status-pill ${u.status === 'Active' ? 'healthy' : 'neutral'}"><span class="dot"></span>${u.status}</span></td>
        <td>${u.lastLogin}</td>
        <td>
          <button class="filter-btn" style="padding:0.3rem 0.6rem; font-size:0.7rem; margin-right:0.3rem;" data-edit-user="${u.id}"><i class="fas fa-edit"></i></button>
          <button class="filter-btn" style="padding:0.3rem 0.6rem; font-size:0.7rem; border-color:#ef4444; color:#ef4444;" data-del-user="${u.id}"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `).join('');
    tbody.querySelectorAll('[data-edit-user]').forEach(btn => {
      btn.addEventListener('click', () => showToast(`Editing user...`, 'info'));
    });
    tbody.querySelectorAll('[data-del-user]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (confirm('Delete this user?')) {
          users = users.filter(u => u.id !== parseInt(btn.dataset.delUser));
          renderUsersTable();
          showToast('User deleted', 'success');
        }
      });
    });
  }

  function openIncidentDetail(incId) {
    const inc = incidents.find(i => i.id === incId);
    if (!inc) return;
    currentIncidentId = incId;
    document.getElementById('incDetailTitle').textContent = inc.id + ' — ' + inc.type;
    const body = document.getElementById('incDetailBody');
    body.replaceChildren();
    const status = document.createElement('span');
    status.className = `status-pill ${inc.status === 'Open' ? 'warning' : 'healthy'}`;
    status.textContent = inc.status;
    body.appendChild(status);

    const details = document.createElement('div');
    details.className = 'incident-detail-grid';
    [
      ['Type', inc.type],
      ['Zone', inc.zone],
      ['Animal', inc.animal || '—'],
      ['Reported', inc.time],
    ].forEach(([label, value]) => {
      const field = document.createElement('div');
      const fieldLabel = document.createElement('div');
      fieldLabel.className = 'form-label-sm';
      fieldLabel.textContent = label;
      const fieldValue = document.createElement('div');
      fieldValue.className = 'incident-detail-value';
      fieldValue.textContent = value || '—';
      field.append(fieldLabel, fieldValue);
      details.appendChild(field);
    });
    body.appendChild(details);

    const descriptionLabel = document.createElement('div');
    descriptionLabel.className = 'form-label-sm';
    descriptionLabel.textContent = 'Description';
    const description = document.createElement('div');
    description.className = 'incident-detail-description';
    description.textContent = inc.description || 'No description provided.';
    body.append(descriptionLabel, description);
    openModal('incidentDetailModal');
  }

  document.getElementById('resolveIncidentBtn').addEventListener('click', async () => {
    if (!currentIncidentId) return;
    const inc = incidents.find(i => i.id === currentIncidentId);
    if (!inc || inc.status === 'Resolved') return;
    const button = document.getElementById('resolveIncidentBtn');
    button.disabled = true;
    try {
      const response = await fetch(`/api/incidents/${encodeURIComponent(currentIncidentId)}`, { method: 'PATCH' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Incident update failed (${response.status})`);
      Object.assign(inc, result, { time: 'just now' });
      renderIncidentsTable();
      renderRecentIncidents();
      closeModal('incidentDetailModal');
      showToast(`${inc.id} resolved`, 'success');
    } catch (error) {
      console.error('Incident resolution failed:', error);
      showToast(error.message || 'Unable to resolve the incident.', 'warning');
    } finally {
      button.disabled = false;
    }
  });

  // ---------- TASKS ----------
  function renderTasks() {
    const container = document.getElementById('taskListContainer');
    if (!container) return;
    container.innerHTML = tasks.map(t => `
      <div class="task-card ${t.done ? 'done' : ''}" data-task-id="${t.id}">
        <div class="task-checkbox ${t.done ? 'done' : ''}" data-toggle="${t.id}">${t.done ? '<i class="fas fa-check" style="font-size:0.7rem;"></i>' : ''}</div>
        <div class="task-info"><div class="task-title">${t.title}</div><div class="task-meta">${t.zone} · ${t.meta}</div></div>
        <span class="task-priority ${t.priority}">${t.priority.toUpperCase()}</span>
      </div>
    `).join('');
    container.querySelectorAll('[data-toggle]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(el.dataset.toggle);
        const task = tasks.find(t => t.id === id);
        if (task) {
          task.done = !task.done;
          renderTasks();
          showToast(task.done ? `Completed: ${task.title}` : `Reopened: ${task.title}`, 'success');
        }
      });
    });
    updateTaskStats();
  }

  function updateTaskStats() {
    const total = tasks.length;
    const done = tasks.filter(t => t.done).length;
    document.getElementById('taskTotal').textContent = total;
    document.getElementById('taskDone').textContent = done;
    document.getElementById('taskPending').textContent = total - done;
  }

  // ---------- API KEYS & WEBHOOKS ----------
  function renderApiKeys() {
    const container = document.getElementById('apiKeysList');
    if (!container) return;
    container.innerHTML = `
      <div class="endpoint-row"><span class="method-badge get">LIVE</span><span class="endpoint-path">sk_live_wld_7f8e9d2c...</span><span class="endpoint-desc">Created 30d ago</span></div>
      <div class="endpoint-row"><span class="method-badge post">TEST</span><span class="endpoint-path">sk_test_wld_4b6a1e3f...</span><span class="endpoint-desc">Created 12d ago</span></div>
    `;
  }

  function renderWebhookEvents() {
    const container = document.getElementById('webhookEvents');
    if (!container) return;
    const events = [
      { type: 'animal.moved', time: '10:42 AM', target: 'CHIN-001' },
      { type: 'health.alert', time: '10:15 AM', target: 'SNOW-001' },
      { type: 'sensor.offline', time: '09:38 AM', target: 'MARK-001' },
      { type: 'zone.entered', time: '09:12 AM', target: 'SIND-001' },
    ];
    container.innerHTML = events.map(e => `
      <div class="endpoint-row"><span class="method-badge post">POST</span><span class="endpoint-path">${e.type}</span><span class="endpoint-desc">${e.target} · ${e.time}</span></div>
    `).join('');
  }

  let apiUsageChartInst;
  function initApiUsageChart() {
    const ctx = document.getElementById('apiUsageChart');
    if (!ctx) return;
    apiUsageChartInst = new Chart(ctx.getContext('2d'), {
      type: 'line',
      data: {
        labels: Array.from({length: 30}, (_, i) => `Day ${i+1}`),
        datasets: [{
          label: 'Requests',
          data: Array.from({length: 30}, () => Math.floor(Math.random() * 400 + 200)),
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6,182,212,0.1)',
          borderWidth: 2,
          tension: 0.4,
          pointRadius: 0,
          fill: true,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#5b7a8c', font: { size: 9 }, maxTicksLimit: 6 } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 9 } }, beginAtZero: true }
        }
      }
    });
  }

  // ---------- SPECIES ----------
  function renderSpeciesList() {
    const counts = {};
    animals.forEach(a => counts[a.species] = (counts[a.species] || 0) + 1);
    const allSpecies = ['Punjab Urial', 'Markhor', 'Snow Leopard', 'Himalayan Brown Bear', 'Sindh Ibex', 'Chinkara'];
    document.getElementById('speciesList').innerHTML = allSpecies.map(sp => `
      <div class="species-item" data-species="${sp}">
        <span class="sprite-mini" role="img" aria-label="${sp}">${animalIconMarkup(sp, 'species-icon')}</span>
        <span>${sp}</span><span class="count">${counts[sp] || 0}</span>
      </div>
    `).join('');
    document.querySelectorAll('.species-item').forEach(item => {
      item.addEventListener('click', () => {
        const sp = item.dataset.species;
        const animalsNav = document.querySelector('.nav-item[data-page="animals"]');
        if (animalsNav) animalsNav.click();
        setTimeout(() => {
          document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
          const btn = document.querySelector(`.filter-btn[data-filter="${sp}"]`);
          if (btn) btn.classList.add('active');
          renderAnimalsTable(sp);
        }, 50);
      });
    });
  }

  // ---------- ACTIVITY & ZONE ----------
  function renderRecentActivity() {
    const container = document.getElementById('recentActivity');
    container.replaceChildren();
    const recentAnimals = [...animals]
      .sort((left, right) => new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0))
      .slice(0, 5);
    if (!recentAnimals.length) {
      container.textContent = 'No animal activity to display.';
      return;
    }

    recentAnimals.forEach((animal) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'activity-item';
      const icon = document.createElement('div');
      icon.className = `activity-icon ${animal.health === 'HEALTHY' ? 'green' : 'orange'}`;
      const iconGlyph = document.createElement('i');
      iconGlyph.className = `fas ${animal.behavior === 'RESTING' ? 'fa-moon' : animal.behavior === 'WALKING' ? 'fa-route' : 'fa-paw'}`;
      icon.appendChild(iconGlyph);
      const copy = document.createElement('span');
      copy.className = 'activity-text';
      const title = document.createElement('strong');
      title.textContent = `${animal.id} · ${animal.behavior.replaceAll('_', ' ')}`;
      const zone = ZONES.find((entry) => entry.id === animal.zoneId);
      const updatedAt = new Date(animal.updatedAt || Date.now());
      const ageSeconds = Math.max(0, Math.floor((Date.now() - updatedAt.getTime()) / 1000));
      const ageLabel = ageSeconds < 60 ? `${ageSeconds}s ago` : `${Math.floor(ageSeconds / 60)}m ago`;
      const meta = document.createElement('span');
      meta.className = 'activity-meta';
      meta.textContent = `${zone?.name || 'Unknown habitat'} · ${Math.round((animal.speed || 0) * 3.6)} km/h · ${ageLabel}`;
      copy.append(title, meta);
      item.append(icon, copy);
      item.addEventListener('click', () => selectAnimal(animal.id));
      container.appendChild(item);
    });
  }

  function renderZoneGrid() {
    const container = document.getElementById('zoneGrid');
    const summary = document.getElementById('zoneOverviewSummary');
    if (!container || !summary) return;
    const signature = JSON.stringify([
      ZONES.map((zone) => [zone.id, zone.name, zone.color]),
      animals.map((animal) => [animal.id, animal.species, animal.zoneId]),
    ]);
    if (signature === zoneOverviewSignature) return;
    zoneOverviewSignature = signature;
    summary.textContent = `${ZONES.length} habitats · ${animals.length} tracked animals`;
    container.replaceChildren();

    if (!ZONES.length) {
      const empty = document.createElement('div');
      empty.className = 'zone-empty';
      empty.textContent = 'No habitat zones are available.';
      container.appendChild(empty);
      return;
    }

    ZONES.forEach((zone) => {
      const zoneAnimals = animals.filter((animal) => animal.zoneId === zone.id);
      const species = [...new Set(zoneAnimals.map((animal) => animal.species))];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'zone-item';
      card.dataset.zone = zone.id;
      card.style.backgroundColor = `${zone.color}40`;
      card.style.borderColor = `${zone.color}80`;
      const header = document.createElement('span');
      header.className = 'zone-item-header';
      const name = document.createElement('span');
      name.className = 'zone-item-name';
      name.textContent = zone.name;
      const icons = document.createElement('span');
      icons.className = 'zone-mini-icon';
      icons.setAttribute('aria-hidden', 'true');
      icons.innerHTML = species.map((value) => animalIconMarkup(value, 'species-icon')).join('');
      header.append(name, icons);
      const count = document.createElement('span');
      count.className = 'zone-item-count';
      count.textContent = `${zoneAnimals.length} monitored animal${zoneAnimals.length === 1 ? '' : 's'}`;
      const speciesLabel = document.createElement('span');
      speciesLabel.className = 'zone-item-species';
      speciesLabel.textContent = species.length ? species.join(', ') : 'No animals assigned';
      card.append(header, count, speciesLabel);
      card.addEventListener('click', () => {
        if (map) {
          map.setView(zone.center, 15);
          showToast(`Focused on ${zone.name}`, 'info');
        }
      });
      container.appendChild(card);
    });
  }

  function distanceBetweenFixesMeters(previous, current) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const latitudeDelta = radians(current.latitude - previous.latitude);
    const longitudeDelta = radians(current.longitude - previous.longitude);
    const latitude1 = radians(previous.latitude);
    const latitude2 = radians(current.latitude);
    const haversine = Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
    return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  }

  function addGpsMovementSample(changes) {
    if (!changes.length) return;
    const values = {};
    changes.forEach(({ deviceId, distance }) => { values[deviceId] = distance; });
    gpsMovementHistory.push({
      label: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      values,
    });
    if (gpsMovementHistory.length > 24) gpsMovementHistory.shift();
    updateMobileMovementChart();
  }

  async function refreshMobileTrackerData() {
    try {
      const response = await fetch('/api/locations');
      if (!response.ok) throw new Error(`Mobile locations API returned ${response.status}`);
      const result = await response.json();
      if (!result || !Array.isArray(result.items)) throw new Error('Mobile locations API response has no items list');

      const configuredIds = new Set((WIS_INITIAL_STATE.mobileTrackers || []).map((tracker) => tracker.deviceId));
      const nextFixChanges = [];
      mobileTrackers = result.items.map((tracker) => {
        if (!configuredIds.has(tracker.deviceId)) throw new Error('Mobile locations API returned an unknown deviceId');
        const location = tracker.location;
        if (location && (
          !Number.isFinite(location.latitude) || location.latitude < -90 || location.latitude > 90 ||
          !Number.isFinite(location.longitude) || location.longitude < -180 || location.longitude > 180 ||
          (location.accuracy !== null && !Number.isFinite(location.accuracy))
        )) {
          throw new Error(`Mobile locations API returned invalid coordinates for ${tracker.deviceId}`);
        }

        if (!location) return { ...tracker, speedMps: null };
        const receivedAt = location.receivedAt || location.timestamp;
        const receivedAtMs = Date.parse(receivedAt);
        const previous = previousTrackerFixes.get(tracker.deviceId);
        let speedMps = previous ? previous.speedMps : null;
        if (previous && receivedAt !== previous.receivedAt) {
          const distance = distanceBetweenFixesMeters(previous, location);
          const elapsedSeconds = Math.max((receivedAtMs - previous.receivedAtMs) / 1000, 0.1);
          speedMps = distance / elapsedSeconds;
          nextFixChanges.push({ deviceId: tracker.deviceId, distance });
        } else if (!previous) {
          nextFixChanges.push({ deviceId: tracker.deviceId, distance: null });
        }
        previousTrackerFixes.set(tracker.deviceId, {
          latitude: location.latitude,
          longitude: location.longitude,
          receivedAt,
          receivedAtMs,
          speedMps,
        });
        return { ...tracker, speedMps };
      });

      renderMobileTrackerCards();
      updateAllMobileGpsMarkers();
      addGpsMovementSample(nextFixChanges);
      const errorBanner = document.getElementById('mobileTrackerFeedError');
      if (errorBanner) errorBanner.hidden = true;

      mobileGpsRefreshErrorShown = false;
      mobileGpsRefreshDelay = 2000;
    } catch (error) {
      const errorBanner = document.getElementById('mobileTrackerFeedError');
      if (errorBanner) {
        errorBanner.hidden = false;
        errorBanner.textContent = 'Could not refresh the phone GPS feeds. The last received fixes remain visible.';
      }
      if (!mobileGpsRefreshErrorShown) {
        console.error('Mobile GPS feeds refresh failed:', error);
        showToast('Unable to load phone GPS feeds.', 'warning');
        mobileGpsRefreshErrorShown = true;
      }
      mobileGpsRefreshDelay = Math.min(mobileGpsRefreshDelay * 2, 30_000);
    }
    window.setTimeout(refreshMobileTrackerData, mobileGpsRefreshDelay);
  }

  async function refreshAnimalData() {
    try {
      const response = await fetch('/api/animals?limit=100');
      if (!response.ok) throw new Error(`Animal API returned ${response.status}`);
      const result = await response.json();
      if (!result || !Array.isArray(result.items)) throw new Error('Animal API response has no items list');

      let addedAnimal = false;
      result.items.forEach((updated) => {
        let animal = animals.find((entry) => entry.id === updated.id);
        if (!animal) {
          animal = updated;
          animals.push(animal);
          animalTrails[animal.id] = [{
            lat: animal.lat,
            lng: animal.lng,
            time: Date.now(),
            activity: animal.behavior,
          }];
          addedAnimal = true;
          return;
        }

        const northMeters = (updated.lat - animal.lat) * 111_320;
        const eastMeters = (updated.lng - animal.lng) * 111_320 *
          Math.cos(animal.lat * Math.PI / 180);
        if (Math.hypot(northMeters, eastMeters) >= 0.25) {
          const trail = animalTrails[animal.id] || (animalTrails[animal.id] = []);
          trail.push({
            lat: updated.lat,
            lng: updated.lng,
            time: Date.now(),
            speed: updated.speed,
            activity: updated.behavior,
          });
          if (trail.length > 200) trail.splice(0, trail.length - 200);
        }
        Object.assign(animal, updated);
      });

      if (addedAnimal) {
        if (map) renderAnimalMarkers('animalMarkers', map);
        if (mapFull) renderAnimalMarkers('animalMarkersFull', mapFull);
        if (mapFullscreen) renderAnimalMarkers('animalMarkersFullscreen', mapFullscreen);
        renderSpeciesList();
        renderAnimalsTable('all');
        renderZoneGrid();
      }
      updateAllMarkers();
      updateLivePanel();
      animalRefreshErrorShown = false;
      animalRefreshDelay = 2000;
    } catch (error) {
      if (!animalRefreshErrorShown) {
        console.error('Animal telemetry refresh failed:', error);
        showToast('Could not refresh simulated animal positions.', 'warning');
        animalRefreshErrorShown = true;
      }
      animalRefreshDelay = Math.min(animalRefreshDelay * 2, 30_000);
    }
    window.setTimeout(refreshAnimalData, animalRefreshDelay);
  }

  function updateLivePanel() {
    const a = animals.find(an => an.id === selectedAnimalId);
    if (!a) return;
    document.getElementById('vitalTemp').innerHTML = `${a.temp.toFixed(1)}<small>°C</small>`;
    document.getElementById('vitalHR').innerHTML = `${Math.round(a.hr)}<small>bpm</small>`;
    document.getElementById('vitalActivity').textContent = a.behavior.replace('_', ' ').charAt(0) + a.behavior.replace('_', ' ').slice(1).toLowerCase();
    const badge = document.getElementById('panelHealthBadge');
    const healthLabel = a.health.charAt(0) + a.health.slice(1).toLowerCase();
    badge.textContent = healthLabel;
    badge.className = 'health-badge ' + a.health.toLowerCase();
    document.getElementById('vitalHealth').textContent = healthLabel;
    document.getElementById('vitalHealth').style.color = a.health === 'HEALTHY' ? '#4ade80' : a.health === 'WARNING' ? '#f97316' : '#ef4444';
    document.getElementById('locZone').textContent = ZONES.find(zone => zone.id === a.zoneId)?.name || '—';
    document.getElementById('locCoords').textContent = `${a.lat.toFixed(4)}, ${a.lng.toFixed(4)}`;
    if (healthTempChartInst) { healthTempChartInst.data.datasets[0].data.shift(); healthTempChartInst.data.datasets[0].data.push(a.temp); healthTempChartInst.update('none'); }
    if (healthHRChartInst) { healthHRChartInst.data.datasets[0].data.shift(); healthHRChartInst.data.datasets[0].data.push(a.hr); healthHRChartInst.update('none'); }
    document.getElementById('reportTotal').textContent = animals.length;
    document.getElementById('reportHealthy').textContent = animals.filter(a => a.health === 'HEALTHY').length;
    const avgTemp = animals.reduce((s, a) => s + a.temp, 0) / animals.length;
    document.getElementById('reportAvgTemp').innerHTML = `${avgTemp.toFixed(1)}<small style="font-size:0.9rem;">°C</small>`;
    const avgHR = animals.reduce((s, a) => s + a.hr, 0) / animals.length;
    document.getElementById('reportAvgHR').innerHTML = `${Math.round(avgHR)}<small style="font-size:0.9rem;">bpm</small>`;
  }

  // ---------- TOAST ----------
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    const icon = type === 'critical' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : type === 'success' ? 'fa-check-circle' : 'fa-info-circle';
    toast.innerHTML = `<i class="fas ${icon}"></i><span>${message}</span>`;
    document.getElementById('toastContainer').appendChild(toast);
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    requestAnimationFrame(() => {
      toast.style.transition = 'opacity 0.35s ease, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(0)';
    });
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(30px)';
      setTimeout(() => toast.remove(), 400);
    }, 3400);
    while (document.getElementById('toastContainer').children.length > 4) {
      document.getElementById('toastContainer').firstChild.remove();
    }
  }

  function openModal(id) { document.getElementById(id).classList.add('open'); }
  function closeModal(id) { document.getElementById(id).classList.remove('open'); }
  document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.close)));
  document.querySelectorAll('.modal-overlay').forEach(overlay => overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('open'); }));

  // ---------- USER PROFILE ----------
  document.getElementById('userProfileBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('profileDropdown').classList.toggle('open');
    document.getElementById('userProfileBtn').classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    const dd = document.getElementById('profileDropdown');
    const btn = document.getElementById('userProfileBtn');
    if (!dd.contains(e.target) && !btn.contains(e.target)) { dd.classList.remove('open'); btn.classList.remove('open'); }
    const ndd = document.getElementById('notifDropdown');
    const nbtn = document.getElementById('notifBtn');
    if (ndd && !ndd.contains(e.target) && !nbtn.contains(e.target)) ndd.classList.remove('open');
  });

  document.querySelectorAll('.role-option').forEach(opt => {
    opt.addEventListener('click', () => { if (opt.dataset.role !== currentRole) switchRole(opt.dataset.role); });
  });

  document.getElementById('ddProfile').addEventListener('click', () => showToast('Profile page', 'info'));
  document.getElementById('ddPrefs').addEventListener('click', () => document.querySelector('.nav-item[data-page="settings"]')?.click());
  document.getElementById('ddSignOut').addEventListener('click', () => showToast('Sign out requested', 'warning'));

  document.getElementById('notifBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('notifDropdown').classList.toggle('open');
  });

  document.getElementById('markAllRead').addEventListener('click', () => {
    document.getElementById('notifBadge').style.display = 'none';
    showToast('All notifications marked read', 'success');
    document.getElementById('notifDropdown').classList.remove('open');
  });

  // ---------- PANEL TABS ----------
  document.querySelectorAll('.panel-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.ptab-content').forEach(c => c.style.display = 'none');
      const target = document.getElementById('ptab-' + tab.dataset.ptab);
      if (target) target.style.display = 'block';
      if (tab.dataset.ptab === 'history') renderAnimalHistory(selectedAnimalId);
    });
  });

  document.getElementById('panelClose').addEventListener('click', () => {
    document.querySelector('.animal-panel').style.opacity = '0.4';
    setTimeout(() => { document.querySelector('.animal-panel').style.opacity = '1'; }, 200);
  });

  document.getElementById('downloadHistoryBtn').addEventListener('click', () => {
    const a = animals.find(an => an.id === selectedAnimalId);
    const trail = animalTrails[selectedAnimalId] || [];
    let csv = 'AnimalID,Timestamp,Latitude,Longitude,Speed_mps,Zone,Activity\n';
    trail.forEach(p => {
      const zone = ZONES.find(z => z.id === a.zoneId);
      csv += `${a.id},${new Date(p.time).toISOString()},${p.lat.toFixed(6)},${p.lng.toFixed(6)},${a.speed.toFixed(2)},${zone ? zone.name : '—'},${a.behavior}\n`;
    });
    downloadFile(csv, `${selectedAnimalId}_history.csv`);
    showToast(`Downloaded history for ${selectedAnimalId}`, 'success');
  });

  function downloadFile(content, filename) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById('playRouteBtn').addEventListener('click', () => {
    const trail = animalTrails[selectedAnimalId] || [];
    if (trail.length < 2) { showToast('Not enough trail data', 'warning'); return; }
    if (routePlaybackInterval) {
      clearInterval(routePlaybackInterval);
      routePlaybackInterval = null;
      if (playbackMarker && map) map.removeLayer(playbackMarker);
      document.getElementById('playRouteBtn').innerHTML = '<i class="fas fa-play"></i> Play Route';
      return;
    }
    if (!map) return;
    const btn = document.getElementById('playRouteBtn');
    btn.innerHTML = '<i class="fas fa-stop"></i> Stop';
    if (playbackMarker) map.removeLayer(playbackMarker);
    playbackMarker = L.circleMarker([trail[0].lat, trail[0].lng], { radius: 10, fillColor: '#4ade80', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(map);
    const path = trail.map(p => [p.lat, p.lng]);
    const routeLine = L.polyline(path, { color: '#4ade80', weight: 2, opacity: 0.5, dashArray: '4,4' }).addTo(map);
    map.fitBounds(routeLine.getBounds(), { padding: [60, 60] });
    let idx = 0;
    routePlaybackInterval = setInterval(() => {
      idx++;
      if (idx >= trail.length) {
        clearInterval(routePlaybackInterval);
        routePlaybackInterval = null;
        btn.innerHTML = '<i class="fas fa-play"></i> Play Route';
        if (playbackMarker) { map.removeLayer(playbackMarker); playbackMarker = null; }
        setTimeout(() => { if (map && map.hasLayer(routeLine)) map.removeLayer(routeLine); }, 2000);
        return;
      }
      if (playbackMarker) playbackMarker.setLatLng([trail[idx].lat, trail[idx].lng]);
    }, 300);
  });

  document.getElementById('showTrailBtn').addEventListener('click', () => {
    if (!map) return;
    const trail = animalTrails[selectedAnimalId] || [];
    if (trail.length < 2) { showToast('Not enough data', 'warning'); return; }
    const path = trail.map(p => [p.lat, p.lng]);
    const line = L.polyline(path, { color: '#4ade80', weight: 3, opacity: 0.8 }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [60, 60] });
    setTimeout(() => { if (map && map.hasLayer(line)) map.removeLayer(line); }, 5000);
    showToast('Trail shown for 5 seconds', 'info');
  });

  // ---------- DRAW ZONE ----------
  document.getElementById('addZoneBtn').addEventListener('click', () => openModal('zoneModal'));
  document.getElementById('zoneColor').addEventListener('input', (e) => document.getElementById('zoneColorHex').value = e.target.value);
  document.getElementById('drawOnMapBtn').addEventListener('click', () => { closeModal('zoneModal'); startDrawMode(); });

  function startDrawMode() {
    if (!map) return;
    drawMode = true;
    drawnPoints = [];
    document.getElementById('drawBanner').classList.add('active');
    document.getElementById('addZoneBtn').classList.add('active');
    map.getContainer().style.cursor = 'crosshair';
    map.on('click', addDrawPoint);
    map.on('dblclick', finishDraw);
    showToast('Click points on map. Double-click to finish.', 'info');
  }

  function addDrawPoint(e) {
    if (!drawMode) return;
    drawnPoints.push([e.latlng.lat, e.latlng.lng]);
    if (drawnPolyline) map.removeLayer(drawnPolyline);
    if (drawnPoints.length > 1) {
      drawnPolyline = L.polygon(drawnPoints, { color: '#4ade80', weight: 2, fillColor: '#4ade80', fillOpacity: 0.2, dashArray: '5,5' }).addTo(map);
    }
  }

  function finishDraw() {
    if (!drawMode || drawnPoints.length < 3) { showToast('Need at least 3 points', 'warning'); return; }
    map.off('click', addDrawPoint);
    map.off('dblclick', finishDraw);
    map.getContainer().style.cursor = '';
    const lats = drawnPoints.map(p => p[0]);
    const lngs = drawnPoints.map(p => p[1]);
    document.getElementById('zoneNorth').value = Math.max(...lats).toFixed(4);
    document.getElementById('zoneSouth').value = Math.min(...lats).toFixed(4);
    document.getElementById('zoneEast').value = Math.max(...lngs).toFixed(4);
    document.getElementById('zoneWest').value = Math.min(...lngs).toFixed(4);
    drawMode = false;
    document.getElementById('drawBanner').classList.remove('active');
    document.getElementById('addZoneBtn').classList.remove('active');
    if (drawnPolyline) { map.removeLayer(drawnPolyline); drawnPolyline = null; }
    openModal('zoneModal');
    showToast('Zone boundary captured', 'success');
  }

  document.getElementById('cancelDraw').addEventListener('click', () => {
    if (map) {
      map.off('click', addDrawPoint);
      map.off('dblclick', finishDraw);
      map.getContainer().style.cursor = '';
      if (drawnPolyline) { map.removeLayer(drawnPolyline); drawnPolyline = null; }
    }
    drawMode = false;
    document.getElementById('drawBanner').classList.remove('active');
    document.getElementById('addZoneBtn').classList.remove('active');
  });

  document.getElementById('submitZone').addEventListener('click', () => {
    const name = document.getElementById('zoneName').value.trim();
    if (!name) { showToast('Enter a zone name', 'warning'); return; }
    const north = parseFloat(document.getElementById('zoneNorth').value);
    const south = parseFloat(document.getElementById('zoneSouth').value);
    const east = parseFloat(document.getElementById('zoneEast').value);
    const west = parseFloat(document.getElementById('zoneWest').value);
    const color = document.getElementById('zoneColor').value;
    const newZone = { id: 'zone' + (ZONES.length + 1), name, color, center: [(north + south) / 2, (east + west) / 2], bounds: [[south, west], [north, east]] };
    ZONES.push(newZone);
    if (map) addZoneRectangles(map);
    if (mapFull) addZoneRectangles(mapFull);
    renderZoneGrid();
    updateZoneSelects();
    closeModal('zoneModal');
    document.getElementById('zoneName').value = '';
    showToast(`Zone "${name}" added`, 'success');
  });

  function updateZoneSelects() {
    ['newZone', 'incZone'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = ZONES.map(z => `<option value="${z.id}">${z.name}</option>`).join('');
    });
  }

  // ---------- PATROL ----------
  let patrolRouteLayerGroup = null;
  document.getElementById('editPatrolBtn').addEventListener('click', () => {
    if (!mapPatrol) return;
    patrolPoints = [];
    document.getElementById('patrolDrawBanner').classList.add('active');
    document.getElementById('editPatrolBtn').classList.add('active');
    mapPatrol.getContainer().style.cursor = 'crosshair';
    mapPatrol.on('click', addPatrolPoint);
    mapPatrol.on('dblclick', finishPatrolDraw);
    showToast('Click to add waypoints', 'info');
  });

  function addPatrolPoint(e) {
    patrolPoints.push([e.latlng.lat, e.latlng.lng]);
    if (patrolPolyline) mapPatrol.removeLayer(patrolPolyline);
    if (patrolPoints.length > 1) {
      patrolPolyline = L.polyline(patrolPoints, { color: '#4ade80', weight: 3, opacity: 0.8, dashArray: '8,8' }).addTo(mapPatrol);
    }
    L.circleMarker(e.latlng, { radius: 5, fillColor: '#4ade80', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(mapPatrol);
  }

  function finishPatrolDraw() {
    if (patrolPoints.length < 2) { showToast('Need at least 2 points', 'warning'); return; }
    mapPatrol.off('click', addPatrolPoint);
    mapPatrol.off('dblclick', finishPatrolDraw);
    mapPatrol.getContainer().style.cursor = '';
    document.getElementById('patrolDrawBanner').classList.remove('active');
    document.getElementById('editPatrolBtn').classList.remove('active');
    if (patrolRouteLayerGroup) mapPatrol.removeLayer(patrolRouteLayerGroup);
    drawPatrolRoute(patrolPoints);
    showToast('Patrol route updated', 'success');
  }

  document.getElementById('cancelPatrolDraw').addEventListener('click', () => {
    if (mapPatrol) {
      mapPatrol.off('click', addPatrolPoint);
      mapPatrol.off('dblclick', finishPatrolDraw);
      mapPatrol.getContainer().style.cursor = '';
      if (patrolPolyline) { mapPatrol.removeLayer(patrolPolyline); patrolPolyline = null; }
    }
    document.getElementById('patrolDrawBanner').classList.remove('active');
    document.getElementById('editPatrolBtn').classList.remove('active');
  });

  function drawPatrolRoute(points) {
    if (!mapPatrol || points.length < 2) return;
    patrolRouteLayerGroup = L.layerGroup().addTo(mapPatrol);
    L.polyline(points, { color: '#4ade80', weight: 3, opacity: 0.8, dashArray: '8, 8' }).addTo(patrolRouteLayerGroup);
    L.circleMarker(points[0], { radius: 10, fillColor: '#4ade80', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(patrolRouteLayerGroup).bindPopup('<b>Start</b>');
    L.circleMarker(points[points.length - 1], { radius: 10, fillColor: '#ef4444', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(patrolRouteLayerGroup).bindPopup('<b>End</b>');
    mapPatrol.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
  }

  // ---------- FILTERS ----------
  document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderAnimalsTable(btn.dataset.filter);
    });
  });

  // ---------- ADD ANIMAL ----------
  document.getElementById('addAnimalBtn2').addEventListener('click', () => { updateZoneSelects(); openModal('addAnimalModal'); });
  document.getElementById('submitAddAnimal').addEventListener('click', () => {
    const species = document.getElementById('newSpecies').value;
    const name = document.getElementById('newName').value.trim() || 'Unnamed';
    const breed = document.getElementById('newBreed').value.trim() || 'Unknown';
    const gender = document.getElementById('newGender').value;
    const age = parseInt(document.getElementById('newAge').value) || 3;
    const weight = parseInt(document.getElementById('newWeight').value) || 400;
    const zoneId = document.getElementById('newZone').value;
    const prefix = species.toUpperCase().slice(0, 4);
    let counter = 1;
    while (animals.find(a => a.id === `${prefix}-${String(counter).padStart(3, '0')}`)) counter++;
    const newId = `${prefix}-${String(counter).padStart(3, '0')}`;
    const zone = ZONES.find(z => z.id === zoneId);
    if (!zone) return;
    const lat = zone.center[0] + (Math.random() - 0.5) * 0.005;
    const lng = zone.center[1] + (Math.random() - 0.5) * 0.005;
    animals.push({ id: newId, species, name, breed, gender, age, weight, zoneId, lat, lng, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.4, hr: 74, speed: 1.2, targetLat: lat, targetLng: lng });
    animalTrails[newId] = [{ lat, lng, time: Date.now() }];
    closeModal('addAnimalModal');
    document.getElementById('addAnimalForm').reset();
    if (map) renderAnimalMarkers('animalMarkers', map);
    if (mapFull) renderAnimalMarkers('animalMarkersFull', mapFull);
    if (mapFullscreen) renderAnimalMarkers('animalMarkersFullscreen', mapFullscreen);
    renderSpeciesList();
    renderAnimalsTable();
    renderZoneGrid();
    selectAnimal(newId);
    showToast(`Added ${newId}`, 'success');
  });

  // ---------- INCIDENT ----------
  document.getElementById('reportIncidentBtn').addEventListener('click', () => {
    updateZoneSelects();
    const sel = document.getElementById('incAnimal');
    sel.innerHTML = '<option value="">— None —</option>' + animals.map(a => `<option value="${a.id}">${a.id} (${a.species})</option>`).join('');
    openModal('incidentModal');
  });
  document.getElementById('submitIncident').addEventListener('click', async () => {
    const type = document.getElementById('incType').value;
    const animal = document.getElementById('incAnimal').value || null;
    const zoneId = document.getElementById('incZone').value;
    const desc = document.getElementById('incDesc').value.trim();
    if (!desc) { showToast('Provide a description', 'warning'); return; }
    const button = document.getElementById('submitIncident');
    button.disabled = true;
    try {
      const response = await fetch('/api/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, animal, zoneId, description: desc }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Incident report failed (${response.status})`);
      incidents.unshift({ ...result, animal: result.animal || '—', time: 'just now' });
      closeModal('incidentModal');
      document.getElementById('incidentForm').reset();
      renderIncidentsTable();
      renderRecentIncidents();
      showToast(`Incident ${result.id} reported`, 'success');
    } catch (error) {
      console.error('Incident report failed:', error);
      showToast(error.message || 'Unable to report the incident.', 'warning');
    } finally {
      button.disabled = false;
    }
  });

  // ---------- ADD TASK ----------
  document.getElementById('addTaskBtn').addEventListener('click', () => openModal('taskModal'));
  document.getElementById('submitTask').addEventListener('click', () => {
    const title = document.getElementById('taskTitle').value.trim();
    if (!title) { showToast('Enter a task title', 'warning'); return; }
    const zone = document.getElementById('taskZone').value;
    const priority = document.getElementById('taskPriority').value;
    const due = document.getElementById('taskDue').value.trim() || 'Today';
    tasks.push({ id: tasks.length + 1, title, zone, priority, meta: `${zone} · Due ${due}`, done: false });
    closeModal('taskModal');
    document.getElementById('taskForm').reset();
    renderTasks();
    showToast(`Task added`, 'success');
  });

  // ---------- ADD DEVICE ----------
  document.getElementById('addDeviceBtn').addEventListener('click', () => {
    const sel = document.getElementById('devAnimal');
    sel.innerHTML = animals.map(a => `<option value="${a.id}">${a.id}</option>`).join('');
    openModal('deviceModal');
  });
  document.getElementById('submitDevice').addEventListener('click', () => {
    const id = document.getElementById('devId').value.trim();
    if (!id) { showToast('Enter device ID', 'warning'); return; }
    const type = document.getElementById('devType').value;
    const animal = document.getElementById('devAnimal').value;
    devices.push({ id, animal, type, battery: 100, signal: 'Good', status: 'Online', lastSeen: 'just now' });
    closeModal('deviceModal');
    document.getElementById('deviceForm').reset();
    renderDevicesTable();
    showToast(`Device ${id} added`, 'success');
  });

  // ---------- ADD USER ----------
  document.getElementById('addUserBtn').addEventListener('click', () => openModal('userModal'));
  document.getElementById('submitUser').addEventListener('click', () => {
    const name = document.getElementById('newUserName').value.trim();
    const email = document.getElementById('newUserEmail').value.trim();
    const role = document.getElementById('newUserRole').value;
    if (!name || !email) { showToast('Fill in all fields', 'warning'); return; }
    users.push({ id: users.length + 1, name, email, role, status: 'Active', lastLogin: 'never' });
    closeModal('userModal');
    document.getElementById('userForm').reset();
    renderUsersTable();
    showToast(`User ${name} added`, 'success');
  });

  // ---------- RESPOND ----------
  document.getElementById('respondAlertBtn').addEventListener('click', function() {
    showToast('Alert acknowledged', 'success');
    this.textContent = 'Dispatched';
    this.style.background = '#4ade80';
    setTimeout(() => { this.textContent = 'Respond'; this.style.background = ''; }, 3000);
  });

  document.getElementById('startPatrolBtn').addEventListener('click', function() {
    this.innerHTML = '<i class="fas fa-check"></i> Patrol Active';
    this.style.background = 'linear-gradient(135deg,#4ade80,#22c55e)';
    showToast('Patrol started', 'success');
  });

  // ---------- DOWNLOADS ----------
  document.querySelectorAll('.download-card').forEach(card => {
    card.addEventListener('click', () => {
      const type = card.dataset.download;
      const labels = { movement: 'Movement Data', health: 'Health Records', activity: 'Activity Log', full: 'Complete Dataset', analytics: 'Analytics Report', json: 'JSON Export' };
      showToast(`Generating ${labels[type]}...`, 'info');
      setTimeout(() => { downloadCSV(type); showToast(`${labels[type]} downloaded`, 'success'); }, 800);
    });
  });

  function downloadCSV(type) {
    let csv = '', filename = '';
    if (type === 'movement') {
      filename = 'wildlife_movement_data.csv';
      csv = 'AnimalID,Timestamp,Latitude,Longitude,Speed_kmh,Zone\n';
      animals.forEach(a => (animalTrails[a.id] || []).forEach(p => {
        const zone = ZONES.find(z => z.id === a.zoneId);
        csv += `${a.id},${new Date(p.time).toISOString()},${p.lat.toFixed(6)},${p.lng.toFixed(6)},${(a.speed * 3.6).toFixed(2)},${zone ? zone.name : 'Unknown'}\n`;
      }));
    } else if (type === 'health') {
      filename = 'wildlife_health_records.csv';
      csv = 'AnimalID,Timestamp,Temperature_C,HeartRate_bpm,HealthStatus\n';
      animals.forEach(a => { for (let i = 0; i < 30; i++) {
        const t = new Date(Date.now() - i * 3600000);
        csv += `${a.id},${t.toISOString()},${(a.temp + (Math.random() - 0.5) * 0.4).toFixed(2)},${Math.round(a.hr + (Math.random() - 0.5) * 10)},${a.health}\n`;
      }});
    } else if (type === 'activity') {
      filename = 'wildlife_activity_log.csv';
      csv = 'AnimalID,Timestamp,Activity,Duration_min\n';
      const behaviors = ['GRAZING', 'WALKING', 'RESTING', 'DRINKING', 'STALKING', 'INVESTIGATING'];
      animals.forEach(a => { for (let i = 0; i < 20; i++) {
        const t = new Date(Date.now() - i * 1800000);
        csv += `${a.id},${t.toISOString()},${behaviors[Math.floor(Math.random()*behaviors.length)]},${Math.round(Math.random()*45+5)}\n`;
      }});
    } else if (type === 'full') {
      filename = 'wildlife_complete_dataset.csv';
      csv = 'AnimalID,Species,Name,Breed,Gender,Age,Weight_kg,Zone,Health,Temperature_C,HeartRate_bpm,Activity,Latitude,Longitude\n';
      animals.forEach(a => {
        const zone = ZONES.find(z => z.id === a.zoneId);
        csv += `${a.id},${a.species},${a.name},${a.breed},${a.gender},${a.age},${a.weight},${zone ? zone.name : '—'},${a.health},${a.temp.toFixed(2)},${Math.round(a.hr)},${a.behavior},${a.lat.toFixed(6)},${a.lng.toFixed(6)}\n`;
      });
      csv += '\n\nINCIDENTS\nIncidentID,Type,Animal,Zone,Time,Status,Description\n';
      incidents.forEach(i => csv += `${i.id},${i.type},${i.animal},${i.zone},${i.time},${i.status},"${i.description}"\n`);
    } else if (type === 'analytics') {
      filename = 'wildlife_analytics_report.csv';
      csv = 'Metric,Value\n';
      csv += `Total Animals,${animals.length}\n`;
      csv += `Healthy,${animals.filter(a => a.health === 'HEALTHY').length}\n`;
      csv += `Warning,${animals.filter(a => a.health === 'WARNING').length}\n`;
      csv += `Critical,${animals.filter(a => a.health === 'CRITICAL').length}\n`;
      csv += `Avg Temperature,${(animals.reduce((s, a) => s + a.temp, 0) / animals.length).toFixed(2)}\n`;
      csv += `Avg Heart Rate,${Math.round(animals.reduce((s, a) => s + a.hr, 0) / animals.length)}\n`;
    } else if (type === 'json') {
      const data = { exportedAt: new Date().toISOString(), totalAnimals: animals.length, animals: animals.map(a => ({ id: a.id, species: a.species, name: a.name, breed: a.breed, gender: a.gender, age: a.age, weight: a.weight, zone: a.zoneId, health: a.health, temperature: a.temp, heartRate: a.hr, behavior: a.behavior, location: { lat: a.lat, lng: a.lng } })), incidents, zones: ZONES };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'wildlife_data.json'; link.click();
      URL.revokeObjectURL(url);
      return;
    }
    downloadFile(csv, filename);
  }

  // ---------- API KEY ----------
  document.getElementById('copyKeyBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('apiKey').textContent).then(() => showToast('API key copied', 'success'));
  });
  document.getElementById('regenerateKeyBtn').addEventListener('click', () => {
    const chars = 'abcdef0123456789';
    let key = 'sk_live_wld_';
    for (let i = 0; i < 32; i++) key += chars[Math.floor(Math.random() * chars.length)];
    document.getElementById('apiKey').textContent = key;
    showToast('New API key generated', 'success');
  });

  // ---------- API DATA EXPLORER ----------
  document.getElementById('runQueryBtn').addEventListener('click', () => {
    const endpoint = document.getElementById('explorerEndpoint').value;
    const output = document.getElementById('explorerOutput');
    const status = document.getElementById('explorerStatus');
    let data;
    if (endpoint === '/api/animals') {
      data = animals.map(a => ({ id: a.id, species: a.species, name: a.name, zone: a.zoneId, health: a.health, temp: parseFloat(a.temp.toFixed(1)), hr: Math.round(a.hr) }));
    } else if (endpoint === '/api/analytics') {
      data = { totalAnimals: animals.length, healthy: animals.filter(a => a.health === 'HEALTHY').length, avgTemp: (animals.reduce((s, a) => s + a.temp, 0) / animals.length).toFixed(2), avgHR: Math.round(animals.reduce((s, a) => s + a.hr, 0) / animals.length) };
    } else if (endpoint === '/api/alerts') {
      data = incidents.filter(i => i.status === 'Open');
    } else if (endpoint.startsWith('/api/animals/')) {
      const id = endpoint.split('/').pop();
      const a = animals.find(x => x.id === id);
      data = a ? { id: a.id, species: a.species, name: a.name, breed: a.breed, zone: a.zoneId, health: a.health, temp: a.temp, hr: a.hr, behavior: a.behavior, location: { lat: a.lat, lng: a.lng } } : { error: 'Not found' };
    }
    output.textContent = JSON.stringify(data, null, 2);
    status.textContent = `200 OK · ${Math.floor(Math.random() * 100 + 80)}ms`;
    status.style.color = '#4ade80';
    showToast(`Query executed: ${endpoint}`, 'success');
  });

  document.querySelectorAll('.endpoint-row[data-endpoint]').forEach(row => {
    row.addEventListener('click', () => {
      const ep = row.dataset.endpoint;
      document.getElementById('explorerEndpoint').value = '/api/animals';
      showToast(`Loaded ${ep}`, 'info');
      document.getElementById('runQueryBtn').click();
    });
  });

  // ---------- SETTINGS ----------
  document.querySelectorAll('.settings-toggle').forEach(btn => {
    btn.addEventListener('click', function() {
      this.classList.toggle('on');
      this.textContent = this.classList.contains('on') ? 'ON' : 'OFF';
    });
  });
  document.getElementById('sensorInterval').addEventListener('change', function() { showToast(`Interval set to ${this.value}`, 'success'); });
  document.getElementById('resetSimBtn').addEventListener('click', () => {
    if (!confirm('Reset simulation?')) return;
    animals = JSON.parse(JSON.stringify(INITIAL_ANIMALS));
    animalTrails = {};
    animals.forEach(a => {
      animalTrails[a.id] = [{ lat: a.lat, lng: a.lng, time: Date.now(), activity: a.behavior }];
    });
    if (map) renderAnimalMarkers('animalMarkers', map);
    if (mapFull) renderAnimalMarkers('animalMarkersFull', mapFull);
    renderSpeciesList(); renderAnimalsTable(); renderZoneGrid();
    selectAnimal('MARK-001');
    showToast('Simulation reset', 'success');
  });
  document.getElementById('exportAllBtn').addEventListener('click', () => { downloadCSV('full'); showToast('Exported all data', 'success'); });
  document.getElementById('exportReportBtn').addEventListener('click', () => { showToast('Generating...', 'info'); setTimeout(() => { downloadCSV('analytics'); showToast('Downloaded', 'success'); }, 800); });
  document.getElementById('viewAllActivity').addEventListener('click', () => document.querySelector('.nav-item[data-page="reports"]')?.click());
  document.getElementById('refreshDevicesBtn').addEventListener('click', () => { devices.forEach(d => { d.battery = Math.max(5, d.battery - Math.floor(Math.random()*3)); }); renderDevicesTable(); showToast('Devices refreshed', 'success'); });
  document.getElementById('genKeyBtn').addEventListener('click', () => showToast('New API key generated', 'success'));

  // ---------- CHARTS ----------
  let activityChartInst, speciesChartInst, healthDistChartInst, zonePopChartInst, healthTempChartInst, healthHRChartInst, mobileMovementChartInst;

  function initCharts() {
    const actCtx = document.getElementById('activityChart').getContext('2d');
    activityChartInst = new Chart(actCtx, {
      type: 'line',
      data: {
        labels: ['12 AM', '4 AM', '8 AM', '12 PM', '4 PM', '8 PM', '12 AM'],
        datasets: [
          { label: 'Markhor', data: [30, 25, 55, 70, 65, 45, 30], borderColor: '#4ade80', backgroundColor: 'rgba(74,222,128,0.1)', borderWidth: 2, tension: 0.4, pointRadius: 3, pointBackgroundColor: '#4ade80', fill: true },
          { label: 'Snow Leopard', data: [20, 35, 45, 40, 50, 55, 25], borderColor: '#3b82f6', borderWidth: 2, tension: 0.4, pointRadius: 3, pointBackgroundColor: '#3b82f6' },
          { label: 'Chinkara', data: [15, 20, 30, 35, 40, 30, 20], borderColor: '#f97316', borderWidth: 2, tension: 0.4, pointRadius: 3, pointBackgroundColor: '#f97316' },
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', labels: { color: '#94a3b8', font: { size: 10, family: 'Inter' }, boxWidth: 10, padding: 8, usePointStyle: true, pointStyle: 'circle' } } }, scales: { x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 9 } } }, y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 9 } }, beginAtZero: true, max: 100 } } }
    });
    const htCtx = document.getElementById('healthTempChart').getContext('2d');
    healthTempChartInst = new Chart(htCtx, { type: 'line', data: { labels: Array(20).fill(''), datasets: [{ data: Array(20).fill(38.5), borderColor: '#f97316', backgroundColor: 'rgba(249,115,22,0.1)', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: true }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { display: false }, y: { display: false, min: 36, max: 42 } } } });
    const hhCtx = document.getElementById('healthHRChart').getContext('2d');
    healthHRChartInst = new Chart(hhCtx, { type: 'line', data: { labels: Array(20).fill(''), datasets: [{ data: Array(20).fill(75), borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', borderWidth: 1.5, tension: 0.4, pointRadius: 0, fill: true }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { display: false }, y: { display: false, min: 40, max: 130 } } } });
    const spCtx = document.getElementById('speciesChart').getContext('2d');
    const counts = {};
    animals.forEach(a => counts[a.species] = (counts[a.species] || 0) + 1);
    speciesChartInst = new Chart(spCtx, { type: 'doughnut', data: { labels: Object.keys(counts), datasets: [{ data: Object.values(counts), backgroundColor: ['#4ade80', '#3b82f6', '#f97316', '#ef4444', '#8b5cf6', '#eab308'], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#94a3b8', font: { size: 10 }, boxWidth: 10, usePointStyle: true, pointStyle: 'circle' } } }, cutout: '60%' } });
    const hdCtx = document.getElementById('healthDistChart').getContext('2d');
    healthDistChartInst = new Chart(hdCtx, { type: 'doughnut', data: { labels: ['Healthy', 'Warning', 'Critical'], datasets: [{ data: [6, 0, 0], backgroundColor: ['#4ade80', '#f97316', '#ef4444'], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#94a3b8', font: { size: 10 }, boxWidth: 10, usePointStyle: true, pointStyle: 'circle' } } }, cutout: '60%' } });
    const zpCtx = document.getElementById('zonePopChart').getContext('2d');
    const zoneCounts = ZONES.map(z => animals.filter(a => a.zoneId === z.id).length);
    zonePopChartInst = new Chart(zpCtx, { type: 'bar', data: { labels: ZONES.map(z => z.name.split(' ')[0]), datasets: [{ data: zoneCounts, backgroundColor: ZONES.map(z => z.color), borderRadius: 6, borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#5b7a8c', font: { size: 10 } } }, y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 10 } }, beginAtZero: true } } } });
    const movementCtx = document.getElementById('mobileMovementChart').getContext('2d');
    mobileMovementChartInst = new Chart(movementCtx, {
      type: 'line',
      data: {
        labels: [],
        datasets: mobileTrackers.map((tracker) => ({
          label: `${tracker.species} · ${tracker.name}`,
          data: [],
          borderColor: tracker.color,
          backgroundColor: `${tracker.color}20`,
          borderWidth: 2,
          pointRadius: 2,
          tension: 0.25,
          spanGaps: false,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#94a3b8', font: { size: 9 }, boxWidth: 8, usePointStyle: true, pointStyle: 'circle' },
          },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${context.parsed.y === null ? 'waiting for next fix' : `${context.parsed.y.toFixed(1)} m`}` } },
        },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 8 }, maxTicksLimit: 5 } },
          y: { beginAtZero: true, title: { display: true, text: 'Distance between fixes (m)', color: '#8195a5', font: { size: 8 } }, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#5b7a8c', font: { size: 8 }, maxTicksLimit: 4 } },
        },
      },
    });
  }

  function updateMobileMovementChart() {
    if (!mobileMovementChartInst) return;
    mobileMovementChartInst.data.labels = gpsMovementHistory.map((sample) => sample.label);
    mobileMovementChartInst.data.datasets.forEach((dataset, index) => {
      const tracker = mobileTrackers[index];
      dataset.data = gpsMovementHistory.map((sample) => (
        Object.prototype.hasOwnProperty.call(sample.values, tracker.deviceId)
          ? sample.values[tracker.deviceId]
          : null
      ));
    });
    mobileMovementChartInst.update('none');
  }

  function updateCharts() {
    if (speciesChartInst) {
      const counts = {};
      animals.forEach(a => counts[a.species] = (counts[a.species] || 0) + 1);
      speciesChartInst.data.labels = Object.keys(counts);
      speciesChartInst.data.datasets[0].data = Object.values(counts);
      speciesChartInst.update('none');
    }
    if (healthDistChartInst) {
      healthDistChartInst.data.datasets[0].data = [animals.filter(a => a.health === 'HEALTHY').length, animals.filter(a => a.health === 'WARNING').length, animals.filter(a => a.health === 'CRITICAL').length];
      healthDistChartInst.update('none');
    }
    if (zonePopChartInst) {
      zonePopChartInst.data.datasets[0].data = ZONES.map(z => animals.filter(a => a.zoneId === z.id).length);
      zonePopChartInst.data.labels = ZONES.map(z => z.name.split(' ')[0]);
      zonePopChartInst.update('none');
    }
  }

  // ---------- MAPS INIT ----------
  function initDashboardMap() {
    map = initLeafletMap('map', { zoom: 14 });
    if (!map) return;
    addZoneRectangles(map);
    map.on('move zoom moveend zoomend', () => updateMarkerPositions(map, 'animalMarkers'));
    renderAnimalMarkers('animalMarkers', map);
    updateMobileGpsMarker(map);
    setTimeout(() => fitAllAnimals(map), 500);
    document.getElementById('zoomIn').addEventListener('click', () => map.zoomIn());
    document.getElementById('zoomOut').addEventListener('click', () => map.zoomOut());
    document.getElementById('resetView').addEventListener('click', () => { fitAllAnimals(map); showToast('Fitted to all animals', 'info'); });
    document.getElementById('fullscreenBtn').addEventListener('click', () => openFullscreenMap());
    setTimeout(() => { map.invalidateSize(); updateMarkerPositions(map, 'animalMarkers'); }, 200);
  }

  function initFullMap() {
    mapFull = initLeafletMap('mapFull', { zoom: 14 });
    if (!mapFull) return;
    addZoneRectangles(mapFull);
    mapFull.on('move zoom moveend zoomend', () => updateMarkerPositions(mapFull, 'animalMarkersFull'));
    renderAnimalMarkers('animalMarkersFull', mapFull);
    updateMobileGpsMarker(mapFull);
    setTimeout(() => {
      mapFull.invalidateSize();
      fitAllAnimals(mapFull);
      updateMarkerPositions(mapFull, 'animalMarkersFull');
    }, 200);
    document.getElementById('zoomInFull').addEventListener('click', () => mapFull.zoomIn());
    document.getElementById('zoomOutFull').addEventListener('click', () => mapFull.zoomOut());
    document.getElementById('resetViewFull').addEventListener('click', () => { fitAllAnimals(mapFull); showToast('Fitted', 'info'); });
    document.getElementById('fitAllBtn').addEventListener('click', () => { fitAllAnimals(mapFull); showToast('Fitted', 'info'); });
    document.getElementById('fullscreenBtn2').addEventListener('click', () => openFullscreenMap());
  }

  function initPatrolMap() {
    mapPatrol = initLeafletMap('mapPatrol', { zoom: 13 });
    if (!mapPatrol) return;
    const routePoints = [[33.7060, 73.0400], [33.7000, 73.0500], [33.7000, 73.0700], [33.6940, 73.0750], [33.6800, 73.0650], [33.6750, 73.0650], [33.6700, 73.0750], [33.6650, 73.0800]];
    patrolPoints = routePoints;
    drawPatrolRoute(routePoints);
    document.getElementById('zoomInPatrol').addEventListener('click', () => mapPatrol.zoomIn());
    document.getElementById('zoomOutPatrol').addEventListener('click', () => mapPatrol.zoomOut());
    document.getElementById('resetPatrolView').addEventListener('click', () => mapPatrol.fitBounds(L.latLngBounds(patrolPoints), { padding: [40, 40] }));
    setTimeout(() => mapPatrol.invalidateSize(), 200);
  }

  function openFullscreenMap() {
    document.getElementById('fullscreenModal').classList.add('open');
    setTimeout(() => {
      if (!mapFullscreen) {
        mapFullscreen = initLeafletMap('mapFullscreen', { zoom: 14 });
        if (mapFullscreen) {
          addZoneRectangles(mapFullscreen);
          mapFullscreen.on('move zoom moveend zoomend', () => updateMarkerPositions(mapFullscreen, 'animalMarkersFullscreen'));
          renderAnimalMarkers('animalMarkersFullscreen', mapFullscreen);
          updateMobileGpsMarker(mapFullscreen);
          setTimeout(() => {
            mapFullscreen.invalidateSize();
            fitAllAnimals(mapFullscreen);
          }, 200);
        }
      } else {
        setTimeout(() => {
          mapFullscreen.invalidateSize();
          fitAllAnimals(mapFullscreen);
        }, 100);
      }
    }, 100);
    document.getElementById('zoomInFS').onclick = () => mapFullscreen && mapFullscreen.zoomIn();
    document.getElementById('zoomOutFS').onclick = () => mapFullscreen && mapFullscreen.zoomOut();
    document.getElementById('fitAllFullscreen').onclick = () => mapFullscreen && fitAllAnimals(mapFullscreen);
    document.getElementById('closeFullscreen').onclick = () => document.getElementById('fullscreenModal').classList.remove('open');
  }

  // ---------- LOOP ----------
  // ---------- INIT ----------
  window.addEventListener('load', () => {
    renderSidebarForRole();
    document.querySelector('.nav-item[data-page="dashboard"]')?.classList.add('active');
    renderSpeciesList();
    renderAnimalsTable('all');
    renderRecentActivity();
    renderZoneGrid();
    renderIncidentsTable();
    renderRecentIncidents();
    renderTasks();
    renderDevicesTable();
    renderUsersTable();
    renderApiKeys();
    renderWebhookEvents();
    initCharts();
    selectAnimal('MARK-001');
    updateZoneSelects();
    setTimeout(initDashboardMap, 150);
    refreshAnimalData();
    renderMobileTrackerCards();
    refreshMobileTrackerData();
    document.getElementById('mobileTrackerCards')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-focus-tracker]');
      if (button && !button.disabled) focusMobileTracker(button.dataset.focusTracker);
    });
    document.querySelectorAll('[data-open-trackers]').forEach((button) => {
      button.addEventListener('click', () => document.querySelector('.nav-item[data-page="animals"]')?.click());
    });
    document.getElementById('viewAllIncidents')?.addEventListener('click', () => {
      document.querySelector('.nav-item[data-page="incidents"]')?.click();
    });
    setInterval(() => { updateLivePanel(); if (document.getElementById('page-dashboard').classList.contains('active')) renderZoneGrid(); }, 1500);
    setInterval(updateCharts, 3000);
    setTimeout(() => showToast('WIS dashboard ready', 'success'), 800);
  });

  window.addEventListener('resize', () => {
    if (map) map.invalidateSize();
    if (mapFull) mapFull.invalidateSize();
    if (mapPatrol) mapPatrol.invalidateSize();
    if (mapFullscreen) mapFullscreen.invalidateSize();
    if (historyMiniMap) historyMiniMap.invalidateSize();
    setTimeout(updateAllMarkers, 200);
  });
