const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../app');
const simulationRuntime = require('../services/simulationRuntime');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  simulationRuntime.stop();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('renders the componentized dashboard with current server data', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);

  const html = await response.text();
  assert.match(html, /<h1>WIS<\/h1>/);
  assert.match(html, /id="page-dashboard"/);
  assert.match(html, /id="page-animals"/);
  assert.match(html, /id="page-incidents"/);
  assert.match(html, /id="page-reports"/);
  assert.match(html, /"id":"MARK-001"/);
  assert.match(html, /data-focus-latest-gps="dashboard"/);
  assert.match(html, /Quaid-i-Azam University \(QAU\)/);
  assert.doesNotMatch(html, /id="mobileTrackerCards"/);
});

test('renders newly created API data into the next EJS page response', async () => {
  const created = await fetch(`${baseUrl}/api/animals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      species: 'Chinkara',
      name: 'EJS Page Check',
      breed: 'Indian gazelle',
      gender: 'Female',
      age: 2,
      weight: 35,
      zoneId: 'zone1',
    }),
  });
  assert.equal(created.status, 201);

  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /EJS Page Check/);
});

test('redirects direct requests for the former static homepage', async () => {
  const response = await fetch(`${baseUrl}/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/');
});
