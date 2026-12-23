# WIS EJS Frontend

The frontend is a standalone EJS rendering of the WIS dashboard. It shares the dashboard templates, CSS, browser scripts, and logo with the backend, but uses local sample data so it can run without the API server. This folder does not use React or Vite.

## Requirements and startup

Requires Node.js 22.x and npm.

```powershell
cd implementation\frontend
npm install
npm start
```

Open `http://localhost:4174`. Set `EJS_DEMO_PORT` to choose another port.

## Project layout

```text
frontend/
├── data/sample-data.json       # standalone dashboard fixture
├── package.json
├── public/
│   ├── images/                 # dashboard logo and sample image
│   ├── index.js                # API client (disabled in sample mode)
│   ├── scripts/dashboard.js    # dashboard interactions
│   └── stylesheets/dashboard.css
├── scripts/ejs-demo-server.js  # standalone EJS server
└── views/
    ├── index.ejs
    ├── pages/                  # dashboard sections
    └── partials/               # shared head, header, sidebar, and modals
```

The files under `views/` are intentionally identical to `implementation/backend/views/`. The sample server reads `data/sample-data.json`, builds the initial dashboard state, and renders those shared templates. In sample mode, browser-side API polling is disabled.

To see live server data instead, configure the backend's `AZURE_DOCUMENT_DB` connection string and start it from `implementation/backend`; the backend serves the same dashboard at `http://localhost:3000` with records loaded from Azure DocumentDB.
