# WIS — Viva Reference Guide

**Project:** Wildlife Information System (WIS) — GPS Wildlife Tracking & Statistical Analytics  
**Repository:** `ehtisham-id/wis`  
**Main application:** `implementation/backend` (Express + EJS + Azure DocumentDB)  
**Prepared for:** Software Construction (SM-5) viva / project demonstration

---

## 1. Project Overview

WIS is a GPS-based wildlife tracking and monitoring platform for Pakistan. It stores real telemetry sent by GPS devices, links devices to animal profiles, displays live locations and recorded routes on Leaflet maps, and includes a statistical analytics module that calculates movement, activity, and geographical indicators from actual recorded GPS fixes.

The system **does not generate fake statistics** and does **not seed wildlife, devices, or simulated locations**. Devices and animal records appear only after valid telemetry or assignment data is submitted. When the selected filters do not contain enough valid GPS records, the API and UI return **"Insufficient GPS data"** rather than invented values.

The analytics module keeps two categories clearly separated:

- **Raw GPS attributes** — what the device actually reported: coordinates, timestamp, reported speed, accuracy, altitude, heading, source, simulated-offset flag, and record counts/exclusions.
- **Calculated statistical indicators** — values derived from the recorded fixes: interval speeds, Haversine distances, accelerations, turning angles, home ranges, occupancy heatmap, clusters, elevation change, and geofence crossings.

---

## 2. Project Quick Facts

| Item | Count / Detail |
|---|---|
| Backend framework | Express 4 + EJS |
| Database | Azure DocumentDB (MongoDB-compatible driver) |
| Frontend style | Server-rendered EJS dashboard, vanilla JavaScript, Leaflet maps, Font Awesome, custom CSS |
| Controllers | **3** — `authController`, `gpsController`, `healthController` |
| Models | **4** — `adminModel`, `animalModel`, `gpsDeviceModel`, `geofenceModel` |
| Services | **4** — `authService`, `eventLogger`, `gpsService`, `gpsStatisticsService` |
| Route files | **3** — `api.js`, `auth.js`, `index.js` |
| Middleware files | **5** — `apiCors`, `apiNotFound`, `asyncHandler`, `errorHandler`, `requireAdmin` |
| Exception classes | **1** — `ApiError` |
| Constants files | **1** — `animalOptions.js` (18 species, 3 gender options) |
| EJS view files | **13** — 2 top-level views, 7 page sections, 4 partials |
| Database collections | **5** — `gps_devices`, `gps_locations`, `gps_animals`, `gps_geofences`, `admin_users` |
| Test files | **5** — `api`, `documentDbConfig`, `eventLogger`, `gpsStatistics`, `pages` |
| Automated tests | **25** passing (`npm test`) |
| Dashboard pages | Dashboard, Animal Information, Live Map, GPS Devices, Route History, **GPS Statistics**, Reports |
| Public dashboard scripts | `gps-dashboard.js`, `gps-statistics.js` |

---

## 3. Actors and Roles

### 3.1 Implemented runtime actors

| Actor | Description | Access |
|---|---|---|
| **Administrator / Admin** | Authenticated dashboard user. Manages animals, device assignments, geofences, statistics, and reports. | Session cookie login via `/login`; all dashboard pages and admin APIs |
| **GPS Device / Telemetry Client** | Hardware/Android client that sends telemetry to `POST /api/gps/location`. | Public telemetry endpoint only; no dashboard or read access |
| **System (Express backend)** | Runs offline sweep, validation, persistence, statistics calculations, event logging. | Internal process |

### 3.2 Stakeholder roles defined by the wider WIS requirements

The project documentation/contract mentions these roles: **Administrator, Field Officer, Researcher, Veterinarian, Government Official, Developer**. In the current backend implementation, only the single Admin account is created and enforced; role-based access control for the other roles is a future enhancement. Do not claim they are enforced in the current build.

### 3.3 Main use cases

1. Device sends GPS telemetry (upsert current device state + append history point).
2. Admin logs in with the stored scrypt-hashed account.
3. Admin assigns or edits an animal profile for a GPS device.
4. Admin views live device locations and recorded route history.
5. Admin filters recorded GPS data by animal and date range and calculates statistics.
6. Admin defines circle/polygon geofences and reviews entry/exit crossings.
7. Admin views count-based or time-weighted heatmap on the existing Live Map.
8. Admin downloads a CSV telemetry snapshot from Reports.

---

## 4. Architecture

```text
GPS Device ──POST /api/gps/location──► Express API
                                          │
                                          ▼
                                  gpsController
                                          │
                                          ▼
                                    gpsService
                          ┌───────────────┼────────────────┐
                          ▼               ▼                ▼
                 gpsDeviceModel     animalModel      geofenceModel
                          │               │                │
                          └───────────────┼────────────────┘
                                          ▼
                                   documentDb.js
                                          │
                                          ▼
                              Azure DocumentDB (MongoDB API)

Admin Browser ── / (EJS dashboard) ──► auth / requireAdmin
      │
      ├── gps-dashboard.js  (live devices, animals, history, map, reports)
      └── gps-statistics.js (filters, statistics page, heatmap overlay, geofences)
                          │
                          ▼
                    /api/gps/statistics
                          │
                          ▼
                 gpsStatisticsService.analyze()
```

**Request flow for statistics:**

`GET /api/gps/statistics` → `requireAdmin` → `gpsController.getStatistics` → `gpsService.getStatistics` (validates filters, resolves animal/device/geofence, loads all matching `gps_locations`) → `gpsStatisticsService.analyze` (preprocessing, filtering, calculations) → JSON response with `raw`, `calculated`, `series`, `filters`, `metadata`.

---

## 5. Folder Structure (Backend)

```text
implementation/backend/
├── app.js                     # Express app setup, middleware, route mounting
├── index.js                   # Startup: env, DocumentDB, auth, offline sweep, listen
├── bin/www
├── constants/
│   └── animalOptions.js       # 18 supported species + gender options
├── controllers/               # 3 controllers
│   ├── authController.js      # login/logout/session views
│   ├── gpsController.js       # telemetry, devices, animals, history, statistics, geofences
│   └── healthController.js    # GET /api/health
├── data/
│   └── documentDb.js          # Azure connection, indexes, CRUD, history queries
├── exceptions/
│   └── ApiError.js
├── middleware/                # 5 files
│   ├── apiCors.js
│   ├── apiNotFound.js
│   ├── asyncHandler.js
│   ├── errorHandler.js
│   └── requireAdmin.js
├── models/                    # 4 models
│   ├── adminModel.js
│   ├── animalModel.js
│   ├── gpsDeviceModel.js
│   └── geofenceModel.js
├── public/
│   ├── scripts/gps-dashboard.js
│   ├── scripts/gps-statistics.js
│   └── stylesheets/dashboard.css
├── routes/                    # 3 route files
│   ├── api.js                 # /api/* reference + telemetry + protected GPS endpoints
│   ├── auth.js                # /login, /logout
│   └── index.js               # / dashboard render with initial state
├── services/                  # 4 services
│   ├── authService.js
│   ├── eventLogger.js
│   ├── gpsService.js
│   └── gpsStatisticsService.js
├── tests/                     # 5 test files
└── views/                     # 13 EJS files
    ├── index.ejs, login.ejs
    ├── pages/                 # dashboard, animals, map, devices, history, statistics, reports
    └── partials/              # head, header, sidebar, modals
```

`implementation/frontend` is the standalone fixture-backed EJS prototype/demo. The working GPS application is the backend dashboard; it does not use the sample fixture data.

---

## 6. Database Collections

| Collection | Purpose | Key fields / indexes |
|---|---|---|
| `gps_devices` | Latest telemetry state and animal assignment per device | unique `deviceId`; telemetry fields, assignment fields, `lastReceivedAt`, `status` |
| `gps_locations` | Every accepted GPS fix (history) | index `{deviceId: 1, lastSeen: -1}`; deviceId, lastSeen, lat/lon, accuracy, altitude, speed, heading, simulated flag, source |
| `gps_animals` | Animal profile catalogue | unique `animalId`; name, species, breed, gender, age, weight, imageUrl |
| `gps_geofences` | Predefined circle/polygon boundaries | unique `geofenceId`; name, type, center/radiusKm or vertices, timestamps |
| `admin_users` | Single admin account | `_id: "admin"`, email, scrypt password hash, createdAt |

Existing device IDs, animal IDs, and GPS history are preserved. Deleting an animal clears assignments but keeps devices and history; deleting a device removes its history.

---

## 7. Backend Components

### 7.1 Controllers (3)

- **`authController.js`** — `showLogin`, `login`, `logout`; renders login EJS, validates credentials through `authService`, sets/clears HttpOnly session cookie.
- **`gpsController.js`** — `receiveTelemetry`, `listDevices`, `listAnimals`, `assignAnimal`, `updateAnimal`, `deleteAnimal`, `deleteDevice`, `getHistory`, `getStatistics`, `listGeofences`, `upsertGeofence`, `deleteGeofence`.
- **`healthController.js`** — returns `{ status: "ok", service: "wis-gps-api" }`.

### 7.2 Models (4)

- **`adminModel.js`** — single admin read/create; memory fallback for tests, DocumentDB in production.
- **`animalModel.js`** — animal catalogue CRUD, links device IDs, syncs assignment changes to devices.
- **`gpsDeviceModel.js`** — device map/cache, telemetry save, assignment updates, offline marking, single-device history (`findHistory`) and range/all-device history (`findHistoryRange`).
- **`geofenceModel.js`** — in-memory + DocumentDB geofence CRUD and loading.

### 7.3 Services (4)

- **`authService.js`** — scrypt password hashing/verification, HMAC-SHA256 signed session tokens, 8-hour expiry, timing-safe comparison, config validation.
- **`eventLogger.js`** — structured JSON event logs (request metadata, auth events, telemetry accepted, assignments, offline sweep) without logging secrets or coordinates.
- **`gpsService.js`** — validation of telemetry, assignments, statistics query parameters, geofences; data retrieval and response assembly.
- **`gpsStatisticsService.js`** — mathematical/statistical engine (`analyze`) plus legacy route summary (`summarize`).

### 7.4 Middleware (5)

- `apiCors.js` — CORS headers for API.
- `apiNotFound.js` — JSON 404 for unknown `/api` routes.
- `asyncHandler.js` — wraps async controllers and forwards errors.
- `errorHandler.js` — JSON error response, safe 500 message, event logging.
- `requireAdmin.js` — verifies session cookie; returns 401 JSON for `/api/*`, otherwise redirects to `/login`.

### 7.5 Data layer (`data/documentDb.js`)

- Opens Azure DocumentDB connection and creates indexes.
- Migrates device assignments into `gps_animals` and loads animals/devices/geofences into memory caches.
- CRUD: telemetry upsert, assignment update, animal upsert/delete, device+history delete, offline marking, admin account, geofence upsert/delete.
- History queries: `findGpsHistory` (latest N for one device) and `findGpsLocations` (range/all devices for analytics).

### 7.6 Frontend

- **`gps-dashboard.js`** — 5-second device refresh, animal/device tables, assignment modal, live Leaflet maps (`gpsMap`, `gpsMapFull`), route history, speed chart (SVG), CSV report, map history polyline, exposes `window.WIS_GPS_DASHBOARD` for the statistics script.
- **`gps-statistics.js`** — GPS Statistics page: single animal-or-device dropdown, date-range and section chips, raw vs calculated displays, key indicators, daily/weekly/monthly tables, activity stats, home range/elevation results, in-page canvas heatmap graph with cell labels, heatmap table, frequent-location table, PDF report generation, and heatmap overlay (rectangles + markers) on the existing Live Map with count/time-weighted colour gradient and legend.
- **`statistics.ejs`** — markup included in `views/index.ejs`; nav item in `partials/sidebar.ejs`; map legend in `pages/map.ejs`; styles appended to `dashboard.css`.

---

## 8. GPS Telemetry Flow

1. Device sends JSON to `POST /api/gps/location` (public).
2. `gpsService.validateTelemetry` rejects unknown fields (animal fields must not be sent with telemetry), validates deviceId, status, ISO timestamp with timezone, lat/lon range, battery 0–100, optional accuracy/altitude/speed/heading; heading wraps to 0–359.999°.
3. Telemetry upserts `gps_devices` while preserving assignment fields.
4. Every accepted fix is appended to `gps_locations`.
5. `gpsDeviceModel.markStaleDevicesOffline` marks devices offline after 30 seconds without telemetry.
6. Admin assigns an animal through `PUT /api/gps/devices/:deviceId/assign`; animal profiles live in `gps_animals`.
7. Statistics reads recorded `gps_locations` for the selected device(s)/animal/date range.

---

## 9. Statistical Analytics Module

### 9.1 API endpoint

`GET /api/gps/statistics` — admin required.

| Query parameter | Default | Meaning |
|---|---|---|
| `animalId` | all | Filter by the animal's currently linked device(s). Unknown animal → 404. |
| `deviceId` | all | Filter to one device. |
| `from`, `to` | no limit | ISO date (`YYYY-MM-DD`) or date-time range; inclusive; `from > to` → 400. |
| `speedThresholdKmh` | 0.5 | Active if interval speed > threshold, inactive otherwise. |
| `minStopMinutes` | 5 | Minimum merged stationary duration counted as a stop. |
| `accuracyMaxM` | 100 | Exclude fixes with reported accuracy above this. |
| `maxSpeedKmh` | 150 | Interval speed above this is a GPS outlier. |
| `maxGapMinutes` | 60 | Intervals longer than this are treated as gaps for speed/activity/stop calculations. |
| `gridSizeKm` | 1 | Heatmap cell size. |
| `kdeBandwidthKm` | Silverman rule | Optional KDE bandwidth. |
| `kdeGridSize` | 48 | KDE grid resolution per axis (10–120). |
| `clusterEpsKm` | 0.5 | DBSCAN neighbourhood radius. |
| `clusterMinPoints` | 3 | DBSCAN minimum points. |
| `visitGapMinutes` | 30 | Gap that separates visits inside a cluster. |
| `geofenceId` | all geofences | Restrict crossing analysis to one geofence. |

Invalid numeric/date/identifier parameters return HTTP 400 with `field`.

### 9.2 Data preprocessing and GPS noise handling

Before calculation, `prepareFixes`:

1. Rejects **missing/invalid coordinates** (must be finite and inside −90..90, −180..180).
2. Rejects **invalid timestamps** (must parse to a finite time).
3. Excludes **simulated-offset fixes** (`isSimulatedOffset === true`).
4. Excludes **inaccurate readings** (finite accuracy < 0 or > `accuracyMaxM`).
5. Sorts by device + timestamp.
6. Removes **duplicate device timestamps** (same device and timestamp counted once).
7. Builds intervals per device; an interval is an **outlier** when its computed speed exceeds `maxSpeedKmh`.
8. Removes **isolated interior outlier spikes** (a fix whose surrounding intervals are all outliers), repeated up to two passes.
9. Marks intervals longer than `maxGapMinutes` as **gaps**; gaps are excluded from interval speed statistics, activity, stops, and movement episodes, but valid non-outlier distance still contributes to total distance.

Each exclusion count is reported in `raw.excluded`, so raw and calculated values are auditable.

### 9.3 Raw vs calculated output

```text
{
  filters: { animalId, deviceId, geofenceId, from, to, resolvedDeviceIds },
  generatedAt,
  dataStatus: "sufficient" | "insufficient",
  message: null | "Insufficient GPS data",
  thresholds: { ...used configurable values },
  raw: {
    totalRecords, validFixCount,
    excluded: { simulatedOffset, missingCoordinates, invalidTimestamps,
                inaccurateReadings, duplicateTimestamps, outlierFixes },
    outlierIntervalCount, gapIntervalCount,
    attributes: { reportedSpeedMps, accuracyMeters, altitudeMeters, headingDegrees },
    firstValidFix, lastValidFix, deviceIds, animalIds, elapsedSeconds
  },
  calculated: {
    movement: { ... },
    activity: { ... },
    geography: { projection, homeRange, heatmap, frequentlyVisitedLocations,
                 elevation, geofenceCrossings }
  },
  series: { daily: [...], weekly: [...], monthly: [...] },
  metadata: { formulas and thresholds }
}
```

`raw.attributes.reportedSpeedMps` is the **sensor-reported speed** attribute (m/s). It is distinct from calculated interval speeds, which come from Haversine distance divided by elapsed time.

### 9.4 Movement statistics and formulas

| Indicator | Formula / Method | Units |
|---|---|---|
| Earth distance | **Haversine** with `R = 6,371,000 m`; `a = sin²(Δφ/2) + cos φ1 cos φ2 sin²(Δλ/2)`, `d = 2R·asin(√a)` | m → km |
| Interval speed | `interval distance / interval elapsed time` | km/h |
| Average Speed | `total valid distance / total elapsed time` | km/h |
| Maximum Speed | `max(valid interval speeds)` after outlier filtering | km/h |
| Minimum Speed | `min(valid interval speeds)` | km/h |
| Median Speed | Middle value of sorted valid interval speeds | km/h |
| Total Distance | Sum of Haversine distances between consecutive valid fixes | km |
| Displacement | Straight-line (Haversine) distance from first to last valid fix | km |
| Path Efficiency | `(Displacement / Total Distance) × 100` | % |
| Speed Variance | `Σ(vᵢ − mean)² / n` (population variance) | (km/h)² |
| Speed Standard Deviation | `√[Σ(vᵢ − mean)² / n]` | km/h |
| Acceleration | `(vᵢ − vᵢ₋₁ in m/s) / elapsed time between consecutive interval midpoints` | m/s² |
| Turning Angle | Normalized change in compass bearing between consecutive movement segments (`atan2` bearing; turn wrapped to −180°..180°) | degrees |
| Direction Consistency | Circular resultant length `R = √(mean(sin θ)² + mean(cos θ)²)` over movement bearings | index 0..1 (and %) |

Daily, weekly (ISO week), and monthly series report distance, average speed (`bucket distance / bucket elapsed interval time`), observed seconds, and fix count. Buckets are derived from interval end timestamps in UTC.

### 9.5 Activity statistics

| Indicator | Method |
|---|---|
| Active Time | Sum of durations of valid non-gap intervals with speed > `speedThresholdKmh` |
| Inactive Time | Sum of durations of valid non-gap intervals with speed ≤ `speedThresholdKmh` |
| Movement Ratio | `(Active Time / Total Observed Time) × 100` |
| Stop Count | Consecutive stationary intervals merged; stop counted when duration ≥ `minStopMinutes` |
| Average Stop Duration | Total stop duration / number of stops |
| Maximum Stop Duration | Longest detected stop |
| Movement Episodes | Consecutive active intervals merged into distinct movement periods |
| Average Movement Episode Duration | Total movement episode duration / number of episodes |

**Important viva point:** GPS inactivity is only a movement-threshold measure. It is **not** presented as confirmed sleeping, feeding, or resting behaviour. The API and UI both state this caveat.

### 9.6 Geographical and habitat statistics

| Indicator | Algorithm |
|---|---|
| Projection | WGS 84 coordinates projected to **UTM** (zone chosen from mean longitude; hemisphere from mean latitude; Pakistan falls in UTM zones 42N/43N) |
| Home Range 100% MCP | **Convex hull** of projected distinct locations using Andrew's monotone chain; area by **shoelace formula** |
| Home Range 95% MCP | Remove the farthest `ceil(5% × n)` locations from the centroid (keeping at least 3), then convex hull + shoelace |
| Core Home Range 50% KDE | Gaussian kernel density estimated on a 48×48 grid over the extent plus 3× bandwidth margin (Silverman-style default bandwidth); cells sorted by density until 50% of estimated probability mass is enclosed |
| GPS Location Heatmap | UTM grid cells of size `gridSizeKm`; count observations per cell; time-weighted dwell splits each valid non-gap interval's duration equally between its start and end cells; cell bounds converted back to lat/lon with inverse UTM |
| Frequently Visited Locations | **DBSCAN** clustering on projected coordinates (`clusterEpsKm`, `clusterMinPoints`); visits are temporal episodes separated by `visitGapMinutes`; reports centre, observations, visit count, dwell time |
| Elevation Statistics | Average/min/max of valid altitude readings; consecutive altitude change total gain/loss, max ascent/descent, average change |
| Geofence Crossings | Point-in-polygon ray casting (polygon) or Haversine radius check (circle); state change outside→inside records `entry`, inside→outside records `exit` with timestamp, animal ID, device ID, geofence, coordinates |

### 9.7 Geofence management

- `GET /api/gps/geofences` — list saved boundaries (admin).
- `PUT /api/gps/geofences/:geofenceId` — create/update circle or polygon (admin).
- `DELETE /api/gps/geofences/:geofenceId` — remove boundary (admin).

Circle body:

```json
{
  "name": "Core Habitat",
  "type": "circle",
  "center": { "latitude": 33.6844, "longitude": 73.0479 },
  "radiusKm": 0.5
}
```

Polygon body:

```json
{
  "name": "Protected Zone",
  "type": "polygon",
  "vertices": [
    { "latitude": 33.68, "longitude": 73.04 },
    { "latitude": 33.68, "longitude": 73.05 },
    { "latitude": 33.69, "longitude": 73.05 }
  ]
}
```

### 9.8 Insufficient data behaviour

- Fewer than two usable fixes → `dataStatus: "insufficient"`, `message: "Insufficient GPS data"`.
- Individual indicators return `null` when their prerequisites are not met (e.g., fewer than 3 distinct points for MCP/KDE, no altitude readings, no movement segments).
- The UI prints **"Insufficient GPS data"** for missing indicators and displays a banner when overall data is insufficient.
- No synthetic fallback values are generated anywhere.

### 9.9 UI behaviour

The **GPS Statistics** sidebar page is intentionally compact:

1. One **Select animal or device** dropdown (animals and devices in optgroups).
2. Date-range chips: All time, Last 24 hours, Last 7 days, Last 30 days.
3. Section chips: Overview, Movement, Activity, Habitat.
4. Overview shows the raw GPS record summary, key indicators, and an in-page **GPS location heatmap graph** (canvas) with cell observation counts and estimated time labels, plus a heatmap metric chip pair (Observation count / Estimated time spent), **Show on Live Map**, and **Clear map overlay**.
5. Movement shows indicator cards and daily/weekly/monthly tables; Activity shows activity cards and the behaviour caveat; Habitat shows home range, frequent locations, and elevation.
6. **Download PDF** generates a multi-page report with raw summary, key indicators, the heatmap graph image, movement/activity/geography values, series tables, and frequent locations.

The heatmap graph uses a blue→green→yellow→red gradient, labels the hottest cells with observation count and estimated minutes, and marks frequent-location centres. The same heatmap is drawn as coloured Leaflet rectangles plus circle markers on the existing `gpsMapFull` map with a legend and popups; the map switches to Live Map and fits the heatmap bounds.

---

## 10. API Reference (Current)

All endpoints are under `/api`; admin-protected endpoints require the session cookie obtained from `/login`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Service health |
| POST | `/gps/location` | Public | Receive telemetry; upsert device + append history |
| GET | `/gps/devices` | Admin | List current devices and assignments |
| GET | `/gps/locations` | Admin | Same device rows for map/table clients |
| GET | `/gps/animals` | Admin | List animal records |
| PUT | `/gps/devices/:deviceId/assign` | Admin | Assign/edit animal details for device |
| PUT | `/gps/animals/:animalId` | Admin | Edit animal profile and sync device records |
| DELETE | `/gps/animals/:animalId` | Admin | Delete animal; preserve devices/history |
| DELETE | `/gps/devices/:deviceId` | Admin | Delete device and its history |
| GET | `/gps/devices/:deviceId/history?limit=5000` | Admin | Latest N fixes + legacy route summary |
| GET | `/gps/statistics` | Admin | Full statistical analytics with filters |
| GET | `/gps/geofences` | Admin | List geofences |
| PUT | `/gps/geofences/:geofenceId` | Admin | Create/update geofence |
| DELETE | `/gps/geofences/:geofenceId` | Admin | Delete geofence |

**Note on legacy route summary:** `GET /gps/devices/:deviceId/history` keeps its existing `statistics` summary (`summarize`) for backward compatibility — it reports route distance, reported-speed average/max, and duration for the route history view. The new `/api/gps/statistics` endpoint is the authoritative module implementing the required formulas (distance/time speed, outlier filtering, median/SD/variance, activity, MCP/KDE, heatmap, clusters, elevation, geofences).

---

## 11. Authentication and Security

- Single admin account stored in `admin_users` with scrypt password hash (16-byte random salt, 64-byte derived key).
- Passwords never hard-coded; first startup requires `ADMIN_EMAIL` + `ADMIN_PASSWORD` (12–256 chars); production requires `SESSION_SECRET` ≥ 32 bytes.
- Session cookie: `wis_admin_session`, HttpOnly, SameSite=Strict, path `/`, 8-hour expiry, `Secure` in production; token is HMAC-SHA256 signed base64url payload with expiry and timing-safe verification.
- Telemetry endpoint is intentionally public for devices; admin dashboard/APIs are protected by `requireAdmin`.
- Input validation rejects unknown fields, invalid coordinates/ranges, bad timestamps, bad identifiers, invalid geofence geometry, and invalid numeric query parameters.
- Event logger avoids logging request bodies, passwords, cookies, session tokens, GPS coordinates, or raw database errors.
- Frontend rendering uses DOM creation/textContent for API data, avoiding HTML injection in statistics tables and messages.

---

## 12. Frontend Pages

| Page | Nav ID | Main content |
|---|---|---|
| Live GPS Dashboard | `dashboard` | Device/animal counts, live map, selected device panel, recorded history |
| Animal Information | `animals` | Animal table, edit/delete |
| Live Wildlife Map | `map` | Full-screen Leaflet map, fit-all, heatmap legend/clear control |
| GPS Devices | `devices` | Device table, assign animal, locate on map, delete |
| Route History | `history` | Device selector, legacy stats cards, speed-over-time SVG, history list |
| **GPS Statistics** | `statistics` | Filters, all statistical indicators, tables, geofence manager, heatmap controls |
| Reports | `reports` | Live telemetry counts, species report, CSV download |

Leaflet maps use Esri World Imagery tiles. Device markers show real coordinates; simulated-offset markers are visually distinguished. No fabricated locations are added.

---

## 13. Testing

Command:

```powershell
cd implementation\backend
npm test
```

Uses Node's built-in test runner; tests use in-memory models and do not require Azure.

Current suite: **25 tests passing**

- `api.test.js` — 12 tests: telemetry validation, assignment/edit/delete, history, offline marking, **statistics API + geofence CRUD**, dashboard access/health.
- `gpsStatistics.test.js` — 7 tests: legacy summary, movement/activity calculations, invalid/simulated/inaccurate/duplicate/outlier filtering, insufficient data, home range/heatmap/clusters/elevation/geofence crossings, polygon crossings/turning angles.
- `pages.test.js` — 3 tests: dashboard pages including GPS Statistics markup, `/index.html` redirect, favicon.
- `documentDbConfig.test.js` — 1 test: missing Azure connection setting is reported safely.
- `eventLogger.test.js` — 2 tests: request logging privacy and aborted request logging.

Manual verification ideas for viva:

1. Start backend, log in, observe empty pages show no fake data.
2. Post a sequence of telemetry fixes for one device (different timestamps/coords).
3. Assign an animal to that device.
4. Open **GPS Statistics**, choose animal and date range, apply filters.
5. Compare raw card reported speed vs calculated interval speed.
6. Add a circle geofence around part of the route and re-calculate crossings.
7. Show the heatmap on Live Map, toggle count vs time metric, clear overlay.
8. Select a date range with no records and confirm **"Insufficient GPS data"**.

---

## 14. Running the Application

Requirements: Node.js 22.x and npm.

Environment variables in `implementation/backend/.env` (never commit real secrets):

| Variable | Purpose |
|---|---|
| `AZURE_DOCUMENT_DB` | MongoDB-compatible Azure DocumentDB connection string (required) |
| `AZURE_DOCUMENT_DB_NAME` | Database name, default `wis` |
| `ADMIN_EMAIL` | Initial admin email (required on first startup) |
| `ADMIN_PASSWORD` | Initial admin password, 12–256 chars (required on first startup) |
| `SESSION_SECRET` | Random secret ≥ 32 bytes (required in production) |
| `PORT` | HTTP port, default 3000 |

```powershell
cd implementation\backend
npm install
npm start
```

Open `http://localhost:3000`, sign in, and use the dashboard. The standalone frontend sample can be run separately from `implementation/frontend` (`npm start`, port 4174) but uses fixture data and is not the GPS backend.

---

## 15. Likely Viva Questions & Answers

**Q1. Why use the Haversine formula?**  
It computes great-circle distance between two latitude/longitude points on a sphere with radius 6,371,000 m, handling curvature well for wildlife-scale and cross-region distances without needing a flat-plane approximation.

**Q2. Why convert coordinates to UTM for home range?**  
Polygon area and KDE smoothing need planar coordinates in metres. UTM gives a metric projection appropriate for the dataset's longitude zone (Pakistan is usually zone 42N/43N), so shoelace area and grid cell sizes are meaningful in km².

**Q3. What is the difference between 100% MCP, 95% MCP and 50% KDE?**  
100% MCP is the smallest convex polygon containing all distinct locations. 95% MCP removes the most extreme 5% of locations from the centroid to reduce outlier influence. 50% KDE is the core area containing 50% of estimated utilization probability from a Gaussian kernel density surface.

**Q4. How are GPS outliers and noise handled?**  
Simulated offsets, invalid coordinates/timestamps, inaccurate readings, duplicate timestamps, isolated outlier spikes, and intervals exceeding `maxSpeedKmh` are excluded and counted. Long gaps beyond `maxGapMinutes` are excluded from interval speed/activity analysis. All exclusion counts appear in the `raw` section.

**Q5. Why is average speed not the mean of reported sensor speeds?**  
The requirement defines average speed as total valid distance divided by total elapsed time. Sensor-reported speed is retained separately under raw attributes because it is a raw device measurement, not a derived indicator.

**Q6. What does direction consistency measure?**  
It treats movement bearings as unit vectors on a circle and computes the resultant length `R`. `R` near 1 means consistently directed movement; near 0 means directions cancel out (e.g., a loop or random movement).

**Q7. What is a stop in this system?**  
Consecutive stationary intervals (speed ≤ threshold) are merged into one episode. An episode counts as a stop only if its duration is at least the configurable `minStopMinutes`.

**Q8. Can inactivity be called sleeping or resting?**  
No. GPS can only show that recorded positions moved at or below the speed threshold. The module explicitly warns that GPS inactivity does not confirm sleeping, feeding, or resting behaviour.

**Q9. How is the heatmap time-weighted?**  
Each valid non-gap interval's duration is split equally between the grid cell of its start fix and the grid cell of its end fix, producing estimated dwell time per cell alongside raw observation counts.

**Q10. How are frequently visited locations detected?**  
DBSCAN clusters projected fixes within `clusterEpsKm` with at least `clusterMinPoints` observations. Within each cluster, visits are temporal episodes separated by `visitGapMinutes`.

**Q11. What happens when data is insufficient?**  
The API returns `dataStatus: "insufficient"` and `message: "Insufficient GPS data"`; indicators that cannot be computed are `null`; the UI shows "Insufficient GPS data" instead of fake values.

**Q12. How are geofence crossings detected?**  
Fixes are tested inside/outside each circle (Haversine radius) or polygon (ray casting). A transition outside→inside logs an entry; inside→outside logs an exit, with timestamp, animal ID, device ID, and location.

**Q13. What are the main actors?**  
Admin (authenticated dashboard user), GPS Device/Telemetry Client (public telemetry source), and the System (offline sweep, persistence, analytics). Wider documented roles (Field Officer, Researcher, Veterinarian, etc.) are not enforced yet.

**Q14. How is authentication implemented?**  
Single admin stored with scrypt hash; login issues an HMAC-SHA256 signed session token in an HttpOnly SameSite=Strict cookie with 8-hour expiry; `requireAdmin` guards pages and admin APIs.

**Q15. What are the limitations?**  
Single-admin role model only; telemetry endpoint is unauthenticated by design; KDE/MCP are computational approximations on a grid/projected points; 95% MCP removes points farthest from the centroid; daily/weekly/monthly buckets use UTC; geofences are user-defined rather than preloaded; the standalone fixture frontend is separate from the live backend.

---

## 16. Glossary

- **Fix** — one recorded GPS point.
- **Interval** — pair of consecutive fixes for the same device with elapsed time, Haversine distance, and computed speed.
- **Displacement** — straight-line distance between first and last valid fixes.
- **Path efficiency** — displacement as a percentage of total travelled distance.
- **Active time** — time in intervals above the movement speed threshold.
- **Stop** — merged stationary episode meeting minimum duration.
- **MCP** — Minimum Convex Polygon.
- **KDE** — Kernel Density Estimation.
- **UTM** — Universal Transverse Mercator projected coordinate system.
- **DBSCAN** — density-based spatial clustering algorithm.
- **Geofence** — predefined circle or polygon boundary for entry/exit monitoring.
- **Raw attribute** — value reported by the device.
- **Calculated indicator** — statistic derived by `gpsStatisticsService`.

