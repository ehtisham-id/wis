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

test('renders only the modular GPS dashboard and devices pages', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const html = await response.text();
  assert.match(html, /id="page-dashboard"/);
  assert.match(html, /id="page-devices"/);
  assert.doesNotMatch(html, /id="page-animals"|id="page-incidents"|id="page-reports"|Developer/);
});

test('redirects direct requests for the former static homepage', async () => {
  const response = await fetch(`${baseUrl}/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/');
});
