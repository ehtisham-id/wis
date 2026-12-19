const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('renders useful monitoring tabs without demo, developer, or API-explorer sections', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const html = await response.text();
  for (const page of ['dashboard', 'animals', 'map', 'devices', 'history', 'reports']) {
    assert.match(html, new RegExp(`id="page-${page}"`));
    assert.match(html, new RegExp(`data-page="${page}"`));
  }
  assert.match(html, /id="animalsTableBody"/);
  assert.match(html, /id="gpsMapFull"/);
  assert.match(html, /id="gpsHistoryPageList"/);
  assert.match(html, /id="gpsSpeciesReport"/);
  assert.doesNotMatch(html, /Developer|API Explorer|Demo \+ Live Feeds|\/api\/animals/);
  assert.doesNotMatch(html, /Simulated-offset fixes are excluded from the map/);
});

test('redirects direct requests for the former static homepage', async () => {
  const response = await fetch(`${baseUrl}/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/');
});
