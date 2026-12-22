# Wildlife Information System

This repository contains the WIS project implementation: an Express backend that serves a server-rendered EJS wildlife dashboard and JSON API, plus a standalone EJS frontend sample that uses local JSON data.

## Repository layout

```text
implementation/
├── backend/
│   ├── app.js
│   ├── bin/www
│   ├── controllers/
│   ├── data/store.js
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── public/                 # dashboard browser assets
│   ├── views/                  # modular EJS templates
│   └── tests/
├── frontend/
│   ├── data/sample-data.json
│   ├── public/                 # copies of the EJS dashboard assets
│   ├── scripts/ejs-demo-server.js
│   └── views/                  # same EJS templates as the backend
└── prototype/
    ├── api-structure.json      # proposed API contract
    └── wis-prototype.html      # standalone visual prototype
```

The EJS frontend does not use React or Vite. Its templates preserve the existing WIS dashboard and are shared with the backend to keep the visual interface consistent. The backend dashboard includes a GPS statistical analytics module (`GPS Statistics` page and `/api/gps/statistics`) for movement, activity, home-range, heatmap, elevation, frequent-location, and geofence-crossing statistics calculated from recorded telemetry. See [VIVA.md](VIVA.md) for the architecture and viva reference.

## Run the applications

Requirements: Node.js 22.x and npm.

Run the backend with Azure DocumentDB persistence:

```powershell
cd implementation\backend
npm install
npm start
npm test
```

Configure `AZURE_DOCUMENT_DB` in `implementation/backend/.env` with the MongoDB-compatible Azure DocumentDB connection string before starting. `AZURE_DOCUMENT_DB_NAME` is optional and defaults to `wis`. The backend connects and initializes data before listening at `http://localhost:3000`; it fails startup if the connection string is missing or the database cannot be reached.

On first startup, seeded records are inserted into empty collections. Existing nonempty collections are loaded and preserved, and new API-created or updated records are persisted. The backend renders the dashboard at `/` and provides API routes under `/api`. The test suite uses the in-memory models and does not connect to Azure.

Run the independent frontend sample with fixture data:

```powershell
cd implementation\frontend
npm install
npm start
```

The sample frontend runs at `http://localhost:4174` by default. Set `EJS_DEMO_PORT` to change this port.

## API contract status

The current backend implements the resource endpoints documented in [`implementation/prototype/api-structure.json`](implementation/prototype/api-structure.json), including animals, history, observations, alerts, analytics, tasks, devices, users, and zones. There are contract differences to resolve:

- The contract specifies Bearer authentication; the prototype API is currently unauthenticated.
- Contract user roles (`Administrator`, `Field Officer`, `Researcher`, `Veterinarian`) differ from backend roles (`Admin`, `Data Entry Operator`, `Researcher`, `Government Official`, `Developer`).
- The backend additionally exposes `/api/health`, `/api/incidents/:id` (PATCH), and `/api/simulation` (GET/PATCH).
- The contract's `frontendExports` describe client-side prototype exports, not backend endpoints.

See the [backend README](implementation/backend/README.md) for the API route table and current runtime details.

## Current persistence and security

The backend uses Azure DocumentDB for persistent records and seeds only collections that are empty. The standalone frontend remains fixture-backed by `implementation/frontend/data/sample-data.json`. Authentication and authorization are not implemented, and the prototype setup is not production-ready.

## Project documentation

The project documentation and formal requirements are maintained on the [`documentation`](https://github.com/ehtisham-id/wis/tree/documentation) branch. Diagrams and design artifacts are on the [`artifacts`](https://github.com/ehtisham-id/wis/tree/artifacts) branch.
