# WIS GPS Backend

This Express application serves the WIS GPS dashboard and stores device telemetry, animal assignments, and GPS route history in Azure DocumentDB (MongoDB-compatible). It does not seed wildlife, devices, dashboard activity, or simulated locations. Devices first appear after sending a valid GPS fix.

## Requirements and startup

Requires Node.js 22.x and npm. Set `AZURE_DOCUMENT_DB` to the MongoDB-compatible Azure DocumentDB connection string and optionally set `AZURE_DOCUMENT_DB_NAME` (defaults to `wis`). On first startup, provide `ADMIN_EMAIL` and `ADMIN_PASSWORD` to create the sole admin account. Set `SESSION_SECRET` to a random secret of at least 32 bytes, especially in production.

For Azure App Service, add these values under **Settings → Environment variables → App settings**, then save and restart the app. Azure injects app settings into the Node.js process; it does not load a local `.env` file. Locally, the backend loads `.env` from its own directory. Startup failure logs identify the failing stage and missing/invalid setting name without logging any setting values.

```powershell
cd implementation\backend
npm install
npm start
```

The first successful startup stores a scrypt password hash in `admin_users`; credentials are not hard-coded. Subsequent startups use that account and do not create more users. There is no public registration route. The admin dashboard and read/assignment APIs require login; `/api/gps/location` remains open for device telemetry, and `/api/health` is public. Admin sessions use an HttpOnly, SameSite=Strict cookie and expire after eight hours. The server initializes indexes for GPS and admin collections before listening on port 3000. Set `PORT` to use another port. Startup reports an error and exits if database or first-admin configuration is invalid. The tests use in-memory models and do not require Azure.

### Operational logs

The backend writes structured JSON events to stdout for HTTP request completion/aborts, server lifecycle and failures, authentication outcomes, accepted telemetry, animal assignments, and devices marked offline. Azure App Service can collect these through its application log stream. Request bodies, passwords, cookies, session tokens, GPS coordinates, and raw database error messages are not logged.

Run the tests with:

```powershell
npm test
```

## GPS API

All endpoints are mounted under `/api`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| POST | `/gps/location` | Upsert telemetry for a device and append a GPS history point |
| GET | `/gps/devices` | Admin login required; list current device telemetry and animal assignments |
| GET | `/gps/locations` | Admin login required; return device rows for map and table clients |
| GET | `/gps/animals` | Admin login required; list registered animal records |
| PUT | `/gps/devices/{deviceId}/assign` | Admin login required; assign or edit animal details |
| PUT | `/gps/animals/{animalId}` | Admin login required; edit an animal and sync its linked device records |
| DELETE | `/gps/animals/{animalId}` | Admin login required; remove the animal and clear its device assignments while preserving GPS history |
| DELETE | `/gps/devices/{deviceId}` | Admin login required; permanently delete a device and its GPS history |
| GET | `/gps/devices/{deviceId}/history?limit=5000` | Admin login required; read GPS history and calculated statistics, up to 5,000 points |

### Admin login

Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12–256 characters), and `SESSION_SECRET` in deployment secrets or the local `.env`, then open `/login`. The first admin is created once in the `admin_users` collection; do not share or commit those credentials. Device clients can post telemetry without a dashboard session.

### Submit telemetry

`POST /api/gps/location` accepts only device telemetry. Animal fields are rejected; assignment data must be changed through the dashboard or assignment endpoint.

```json
{
  "deviceId": "WIS-MOB-4821",
  "type": "Mobile Beacon",
  "battery": 87,
  "signal": "Strong",
  "status": "online",
  "lastSeen": "2026-12-19T07:18:00Z",
  "latitude": 12.971599,
  "longitude": 77.594563,
  "accuracy": 5.0,
  "altitude": 920.0,
  "speed": 0.6,
  "heading": 140.0,
  "isSimulatedOffset": false,
  "source": "android_wis_gps"
}
```

Telemetry is upserted by `deviceId`. The upsert changes telemetry fields only and preserves any dashboard assignment. Every accepted fix is appended to `gps_locations` for history.

Numeric values may be sent as JSON numbers or numeric strings. Latitude and longitude must still be valid coordinates; battery must be between 0 and 100. Accuracy, altitude, speed, and heading may be omitted or `null` when the sensor has no measurement. Heading values are normalized as compass angles (`360` becomes `0`, and values outside one revolution wrap into `0`–`359.999...`). `isSimulatedOffset` defaults to `false` when omitted.

### Assign or edit an animal

`PUT /api/gps/devices/{deviceId}/assign` requires a device that has sent telemetry:

```json
{
  "animalId": "WIS-TGR-4821",
  "animalName": "Shera-4821",
  "species": "Tiger",
  "breed": "Bengal tiger",
  "gender": "Female",
  "age": 6,
  "weight": 122.5,
  "imageUrl": "https://example.org/shera.jpg"
}
```

`breed`, `gender`, `age`, `weight`, and `imageUrl` are optional and editable. Animal records are stored in `gps_animals`; existing assignments are migrated into the catalogue on startup. Species must be selected from the supported list in `constants/animalOptions.js`; gender is limited to Female, Male, or Unknown. `imageUrl` accepts an HTTP(S) URL, a local image path, or a PNG/JPEG/WebP data URL (maximum image size 2 MB). To clear optional fields, send an empty value or `null` as appropriate.

### Device and location responses

`GET /api/gps/devices` and `GET /api/gps/locations` return `{ "items": [...], "total": n }`. Each row includes the device ID, assigned animal or `"Unassigned"`, type, battery, signal, status, last seen, coordinates, accuracy, altitude, speed, heading, simulated-offset flag, source, and editable animal details. Device records and route history are stored in the `gps_devices` and `gps_locations` collections.

The history response includes `statistics` calculated from the returned recorded fixes: real-fix count, route distance in meters, average and maximum reported speed in meters per second, speed sample count, and elapsed duration in seconds. Simulated-offset fixes are excluded from statistics. Map views include every device with coordinates, including simulated offsets, which are marked as simulated in the tooltip and with an orange marker. Devices with no coordinates are not placed at fabricated locations. The dashboard plots recorded speed over time, shows route statistics, and displays current device speed; the Reports view can download a CSV snapshot of current telemetry and summary counts.

The dashboard refreshes device data every five seconds and provides live Animal Information, GPS Devices, Route History, and telemetry Reports views. Devices are marked offline 30 seconds after the last telemetry was received; this state is persisted in DocumentDB. Counts and species summaries are derived from current device assignments; no demo wildlife or simulated data is shown. No simulator is started.

## Project layout

```text
backend/
├── app.js
├── index.js
├── controllers/       # GPS and health request handlers
├── data/
│   └── documentDb.js  # Azure connection, indexes, and persistence
├── exceptions/        # API error type
├── middleware/        # CORS, admin authorization, async, and error handling
├── models/            # Admin account, animal registry, GPS device, and history models
├── public/
│   ├── images/
│   ├── scripts/gps-dashboard.js
│   └── stylesheets/dashboard.css
├── routes/            # Login, dashboard, and GPS API routes
├── services/          # Admin authentication, GPS operations, and event logging
├── tests/
└── views/             # Modular dashboard, device table, and assignment form
```

Changes in this repository are local. Updating a separately hosted Azure app requires deploying this backend with its authorized deployment configuration; the production endpoint and its database are not modified by running the local test suite.
