#!/usr/bin/env node

require('dotenv').config();

const app = require('./app');
const debug = require('debug')('backend:server');
const http = require('http');
const documentDb = require('./data/documentDb');
const authService = require('./services/authService');

const port = normalizePort(process.env.PORT || '3000');
app.set('port', port);

const server = http.createServer(app);
server.on('error', onError);
server.on('listening', onListening);

let offlineStatusTimer;

async function startServer() {
  await documentDb.connectAndInitializeGps();
  await authService.initialize();
  const gpsDeviceModel = require('./models/gpsDeviceModel');
  offlineStatusTimer = setInterval(() => {
    gpsDeviceModel.markStaleDevicesOffline().catch((error) => {
      console.error(`Unable to mark stale GPS devices offline: ${error.message}`);
    });
  }, 1_000);
  server.listen(port);
}

startServer().catch(async (error) => {
  console.error(`Backend startup failed: ${error.message}`);
  if (error.cause) {
    console.error(`Startup cause: ${error.cause.name}: ${error.cause.message}`);
  }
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
}

process.once('SIGINT', () => stopServer().catch((error) => {
  console.error(`Backend shutdown failed: ${error.message}`);
  process.exitCode = 1;
}));
process.once('SIGTERM', () => stopServer().catch((error) => {
  console.error(`Backend shutdown failed: ${error.message}`);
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
    console.error(`${bind} ${error.code === 'EACCES' ? 'requires elevated privileges' : 'is already in use'}`);
    process.exit(1);
    return;
  }
  throw error;
}

function onListening() {
  const address = server.address();
  const bind = typeof address === 'string' ? `pipe ${address}` : `port ${address.port}`;
  debug(`Listening on ${bind}`);
}
