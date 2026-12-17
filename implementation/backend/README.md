# WIS Backend

The WIS backend is a Node.js and Express application that serves the wildlife dashboard with EJS and exposes a JSON API under `/api`. It uses Azure DocumentDB (MongoDB-compatible) for persistence, loads existing records at startup, seeds empty collections, and runs a background animal simulator whose changes are persisted.

## Requirements and startup

Requires Node.js 22.x and npm.

```powershell
cd implementation\backend
npm install
npm start
```

Create `implementation/backend/.env` with the Azure DocumentDB MongoDB connection string:

```text
AZURE_DOCUMENT_DB=<Azure DocumentDB MongoDB connection string>
AZURE_DOCUMENT_DB_NAME=wis
```

`AZURE_DOCUMENT_DB_NAME` is optional and defaults to `wis`. The application connects and initializes collections before listening on `http://localhost:3000` by default. Set `PORT` to use a different port. Startup fails explicitly if the connection string is missing or the database is unreachable, and reports the underlying connection error. The tests use in-memory models and do not require Azure.

Run the tests with:

```powershell
npm test
```

## Project layout

```text
backend/
├── app.js
├── bin/www
├── controllers/       # API request handlers
├── data/
│   ├── documentDb.js  # Azure DocumentDB connection, seed/load, and writes
│   └── store.js       # initial seed records
├── exceptions/        # API error type
├── middleware/       # CORS, API 404, and error handling
├── models/            # model access with in-memory cache
├── public/
│   ├── images/
│   ├── index.js       # API data loading and refresh
│   ├── scripts/       # dashboard interactions
│   └── stylesheets/
├── routes/            # server-rendered pages and /api routes
├── services/          # validation, domain logic, simulation
├── tests/
└── views/
    ├── index.ejs
    ├── pages/         # dashboard sections
    └── partials/      # shared head, header, sidebar, and modals
```

The EJS dashboard is rendered at `/`. The page route passes current animals, incidents, tasks, devices, users, zones, analytics, and simulation status to the view. Browser code refreshes those records from the API while the app is running.

## API routes

All endpoints below are mounted under `/api`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | API status |
| GET, POST | `/animals` | List/filter animals; create an animal |
| GET | `/animals/:id` | Animal details |
| GET | `/animals/:id/history` | GPS points and route summary |
| GET | `/locations` | List the Dog, Cat, and Cow GPS trackers and their latest fixes |
| GET | `/location` | Read the latest GPS fix |
| POST | `/location` or `/location/:deviceId` | Send a GPS fix for DOG-001, CAT-001, or COW-001 |
| GET | `/observations` | Generated sensor observation series |
| GET | `/alerts` | List/filter incidents |
| POST | `/incidents` | Create an incident |
| PATCH | `/incidents/:id` | Resolve an incident |
| GET | `/analytics` | Aggregate animal and activity metrics |
| GET, PATCH | `/simulation` | Read or change simulator state |
| GET, POST | `/tasks` | List or create tasks |
| PATCH | `/tasks/:id` | Update task completion |
| GET, POST | `/devices` | List or register devices |
| GET, POST | `/users` | List or create users |
| GET, POST | `/zones` | List or create zones |

Animal list filters are `species`, `health`, `zoneId`, and `search`; pagination uses `limit` and `cursor`. Animal history and observations accept `from` and `to` date filters. Observations also accept `animalId` and `metric` (`temp`, `hr`, or `movement`). Alerts accept `status` (`Open` or `Resolved`).

### Live GPS endpoints

The three GPS trackers are Dog (`DOG-001`), Cat (`CAT-001`), and Cow (`COW-001`). Each device should send its fixes to its own endpoint:

```http
POST /api/location/DOG-001
Content-Type: application/json

{
  "latitude": 31.5497,
  "longitude": 74.3436,
  "accuracy": 8.2,
  "timestamp": "2026-12-17T10:00:00Z"
}
```

`latitude` and `longitude` are required; `accuracy` and `timestamp` are optional. The same fields work with `lat`/`lng` aliases, and the device ID can be sent in the path, the `deviceId` body field, the `id` body field, the `?deviceId=` query parameter, or the `X-Device-ID` header. Unknown device IDs return `400` with the valid IDs. `GET /api/locations` returns all three trackers and their latest fixes; `GET /api/location` returns the most recent fix. GPS updates are stored per device and written to the linked animal record and history.

If your collars use different IDs, update `deviceId` and `animalId` in `backend/data/mobileTrackers.js` and make sure the matching animal exists in `backend/data/store.js` (or add it there); the animal IDs must match for GPS updates to write to the animal record.

List responses use `items` and `total`, except animals which also return `nextCursor`; zones return `items`. Validation errors return status `400` with an `error` and `field`, missing resources return `404`, and duplicate device IDs or user emails return `409`. Created records return `201`.

## `api-structure.json` compatibility

The API currently implements every resource route listed in `../prototype/api-structure.json`, including the documented list wrappers, animal history, observations, analytics, and entity creation/update operations. It is not a complete match to the contract:

| Contract item | Backend status |
|---|---|
| Bearer-token authentication | Not implemented; API requests are currently unauthenticated |
| User role enum (`Administrator`, `Field Officer`, `Researcher`, `Veterinarian`) | Does not match; the backend accepts `Admin`, `Data Entry Operator`, `Researcher`, `Government Official`, and `Developer` |
| `GET /api/health` | Implemented, but not listed in the contract |
| `PATCH /api/incidents/:id` | Implemented as incident resolution, but not listed in the contract |
| `GET` and `PATCH /api/simulation` | Implemented, but not listed in the contract |
| `frontendExports` | These are client-side prototype exports, not backend API endpoints |

The contract currently describes a target authentication and role model that differs from the running prototype. Treat the runtime routes and validations as authoritative until the contract and implementation are intentionally reconciled.

## Runtime and data

The backend stores animals, zones, incidents, tasks, devices, users, and animal histories in separate DocumentDB collections. Startup inserts seed records only if the corresponding collection is empty; it then loads collection contents into the model cache. Existing database records are not overwritten by the seed data. API writes are persisted before success is returned, and animal simulation changes and movement history are written to the database.

The backend requires `AZURE_DOCUMENT_DB` at startup. `AZURE_DOCUMENT_DB_NAME` optionally selects the database and defaults to `wis`. Set the DocumentDB connection string with `retryWrites=false` if your connection string supports that option; the MongoDB client is also configured with retryable writes disabled.

The standalone frontend sample remains independent and uses `implementation/frontend/data/sample-data.json`. Authentication and authorization are not implemented. The prototype is not production-ready.

The prototype CORS middleware allows all origins. Restrict it, and add authentication and authorization, before production use.
