# WIS GPS Backend

This Express application serves the WIS GPS dashboard and stores device telemetry, animal assignments, and GPS route history in Azure DocumentDB (MongoDB-compatible). It does not seed wildlife, devices, dashboard activity, or simulated locations. Devices first appear after sending a valid GPS fix.

## Requirements and startup

Requires Node.js 22.x and npm. Set `AZURE_DOCUMENT_DB` to the MongoDB-compatible Azure DocumentDB connection string and optionally set `AZURE_DOCUMENT_DB_NAME` (defaults to `wis`).

```powershell
cd implementation\backend
npm install
npm start
```

The server initializes indexes for `gps_devices` and `gps_locations` before listening on port 3000. Set `PORT` to use another port. Startup reports an error and exits if the database connection cannot be established. The tests use the in-memory model and do not require Azure.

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
| GET | `/gps/devices` | List devices and their current telemetry and animal assignment |
| GET | `/gps/locations` | Return the device/telemetry rows for map and table clients |
| PUT | `/gps/devices/{deviceId}/assign` | Assign or edit animal details for a device |
| GET | `/gps/devices/{deviceId}/history?limit=500` | Read recorded GPS history, up to 5,000 points |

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

`breed`, `gender`, `age`, `weight`, and `imageUrl` are optional and editable. `imageUrl` accepts an HTTP(S) URL, a local image path, or a PNG/JPEG/WebP data URL (maximum image size 2 MB). To clear optional fields, send an empty value or `null` as appropriate.

### Device and location responses

`GET /api/gps/devices` and `GET /api/gps/locations` return `{ "items": [...], "total": n }`. Each row includes the device ID, assigned animal or `"Unassigned"`, type, battery, signal, status, last seen, coordinates, accuracy, altitude, speed, heading, simulated-offset flag, source, and editable animal details. Device records and route history are stored in the `gps_devices` and `gps_locations` collections.

The dashboard refreshes device data every five seconds, displays only received GPS fixes, excludes fixes marked `isSimulatedOffset: true` from maps and route lines, and provides live Animal Information, GPS Devices, Route History, and telemetry Reports views. Counts and species summaries are derived from current device assignments; no demo wildlife or simulated data is shown. No simulator is started.

## Project layout

```text
backend/
├── app.js
├── index.js
├── controllers/       # GPS and health request handlers
├── data/
│   └── documentDb.js  # Azure connection, indexes, and GPS persistence
├── exceptions/        # API error type
├── middleware/        # CORS, async handling, and API error handling
├── models/            # GPS device and history model
├── public/
│   ├── images/
│   ├── scripts/gps-dashboard.js
│   └── stylesheets/dashboard.css
├── routes/            # Dashboard and GPS API routes
├── services/          # GPS validation and domain operations
├── tests/
└── views/             # Modular dashboard, device table, and assignment form
```

Changes in this repository are local. Updating a separately hosted Azure app requires deploying this backend with its authorized deployment configuration; the production endpoint and its database are not modified by running the local test suite.
