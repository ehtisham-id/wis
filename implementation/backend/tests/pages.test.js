const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');
const authService = require('../services/authService');

let server;
let baseUrl;
let adminCookie;

before(async () => {
  await authService.initialize({
    adminEmail: 'admin@example.test',
    adminPassword: 'test-only-admin-password',
    sessionSecret: 'test-session-secret-with-more-than-32-bytes',
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: 'admin@example.test', password: 'test-only-admin-password' }),
    redirect: 'manual',
  });
  assert.equal(login.status, 302);
  adminCookie = login.headers.get('set-cookie').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('renders useful monitoring tabs without demo, developer, or API-explorer sections', async () => {
  const loginPage = await fetch(`${baseUrl}/login`);
  assert.equal(loginPage.status, 200);
  assert.match(await loginPage.text(), /WIS Admin Login/);

  const invalidLogin = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: 'admin@example.test', password: 'wrong-password' }),
    redirect: 'manual',
  });
  assert.equal(invalidLogin.status, 401);
  assert.match(await invalidLogin.text(), /Email or password is incorrect/);

  const denied = await fetch(baseUrl, { redirect: 'manual' });
  assert.equal(denied.status, 302);
  assert.match(denied.headers.get('location'), /^\/login/);

  const response = await fetch(baseUrl, { headers: { Cookie: adminCookie } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const html = await response.text();
  for (const page of ['dashboard', 'animals', 'map', 'devices', 'history', 'statistics', 'reports']) {
    assert.match(html, new RegExp(`id="page-${page}"`));
    assert.match(html, new RegExp(`data-page="${page}"`));
  }
  assert.match(html, /id="animalsTableBody"/);
  assert.match(html, /id="gpsMapFull"/);
  assert.match(html, /id="gpsHistoryPageList"/);
  assert.match(html, /id="gpsSpeedChart"/);
  assert.match(html, /id="historyAverageSpeed"/);
  assert.match(html, /id="gpsAverageSpeed"/);
  assert.match(html, /id="statisticsTargetSelect"/);
  assert.match(html, /id="statisticsMovementStats"/);
  assert.match(html, /id="statisticsHeatmapCanvas"/);
  assert.match(html, /id="downloadStatisticsPdfBtn"/);
  assert.match(html, /id="statisticsRangeChips"/);
  assert.match(html, /\/scripts\/gps-statistics\.js/);
  assert.doesNotMatch(html, /Geofences &amp; crossings|data-panel="geofences"/);
  assert.match(html, /id="assignedAnimalId"/);
  assert.doesNotMatch(html, /id="assignedAnimalSelect"/);
  assert.match(html, /id="assignedSpecies"/);
  assert.match(html, /value="Tiger">Tiger<\/option>/);
  assert.match(html, /id="downloadReportBtn"/);
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="\/images\/wis-logo\.svg"/);
  assert.match(html, /id="gpsSpeciesReport"/);
  assert.doesNotMatch(html, /Developer|API Explorer|Demo \+ Live Feeds|\/api\/animals/);
  assert.doesNotMatch(html, /Live telemetry connected|apiStatusText|apiStatusDot/);

  const logout = await fetch(`${baseUrl}/logout`, {
    method: 'POST',
    headers: { Cookie: adminCookie },
    redirect: 'manual',
  });
  assert.equal(logout.status, 302);
  const loggedOut = await fetch(baseUrl, {
    headers: { Cookie: logout.headers.get('set-cookie').split(';')[0] },
    redirect: 'manual',
  });
  assert.equal(loggedOut.status, 302);
  assert.match(loggedOut.headers.get('location'), /^\/login/);
});

test('redirects direct requests for the former static homepage', async () => {
  const response = await fetch(`${baseUrl}/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/');
});

test('serves the WIS logo for browser favicon requests', async () => {
  const response = await fetch(`${baseUrl}/favicon.ico`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await response.text(), /WIS wildlife mark/);
});
