#!/usr/bin/env node

require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

const app = require('./app');
const http = require('http');
const documentDb = require('./data/documentDb');
const authService = require('./services/authService');
const { logEvent } = require('./services/eventLogger');

const port = normalizePort(process.env.PORT || '3000');
app.set('port', port);

const server = http.createServer(app);
server.on('error', onError);
server.on('listening', onListening);

let offlineStatusTimer;
let startupStage = 'database.initialization';

async function startServer() {
  await documentDb.connectAndInitializeGps();
  startupStage = 'authentication.initialization';
  await authService.initialize();
  startupStage = 'offline-sweep.initialization';
  const gpsDeviceModel = require('./models/gpsDeviceModel');
  offlineStatusTimer = setInterval(() => {
    gpsDeviceModel.markStaleDevicesOffline().catch((error) => {
      logEvent('error', 'gps.offline_sweep.failed', {
        errorName: typeof error.name === 'string' ? error.name : 'Error',
        errorCode: typeof error.code === 'string' ? error.code : undefined,
      });
    });
  }, 1_000);
  startupStage = 'server.listen';
  server.listen(port);
}

startServer().catch(async (error) => {
  logEvent('error', 'backend.startup.failed', {
    errorName: typeof error.name === 'string' ? error.name : 'Error',
    errorCode: typeof error.code === 'string' ? error.code : undefined,
    stage: startupStage,
    configKey: typeof error.configKey === 'string'
      ? error.configKey
      : typeof error.cause?.configKey === 'string'
        ? error.cause.configKey
        : undefined,
    causeName: typeof error.cause?.name === 'string' ? error.cause.name : undefined,
    causeCode: typeof error.cause?.code === 'string' ? error.cause.code : undefined,
  });
  await documentDb.close();
  process.exitCode = 1;
});

async function stopServer() {
  if (offlineStatusTimer) clearInterval(offlineStatusTimer);
  if (server.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await documentDb.close();
  logEvent('info', 'backend.shutdown.completed');
}

process.once('SIGINT', () => stopServer().catch((error) => {
  logEvent('error', 'backend.shutdown.failed', {
    errorName: typeof error.name === 'string' ? error.name : 'Error',
    errorCode: typeof error.code === 'string' ? error.code : undefined,
  });
  process.exitCode = 1;
}));
process.once('SIGTERM', () => stopServer().catch((error) => {
  logEvent('error', 'backend.shutdown.failed', {
    errorName: typeof error.name === 'string' ? error.name : 'Error',
    errorCode: typeof error.code === 'string' ? error.code : undefined,
  });
  process.exitCode = 1;
}));

function normalizePort(value) {
  const parsedPort = parseInt(value, 10);
  if (Number.isNaN(parsedPort)) return value;
  return parsedPort >= 0 ? parsedPort : false;
}

function onError(error) {
  if (error.syscall !== 'listen') throw error;

  const bind = typeof port === 'string' ? `Pipe ${port}` : `Port ${port}`;
  if (error.code === 'EACCES' || error.code === 'EADDRINUSE') {
    logEvent('error', 'backend.listen.failed', {
      bind,
      errorCode: error.code,
    });
    process.exit(1);
    return;
  }
  throw error;
}

function onListening() {
  const address = server.address();
  const bind = typeof address === 'string' ? `pipe ${address}` : `port ${address.port}`;
  logEvent('info', 'backend.listening', { bind });
}
