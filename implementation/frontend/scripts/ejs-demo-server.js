import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';

const root = path.dirname(fileURLToPath(import.meta.url));
const viewsPath = path.join(root, '..', 'views');
const publicPath = path.join(root, '..', 'public');
const sampleDataPath = path.join(root, '..', 'data', 'sample-data.json');

function getAnalytics(animals) {
  const counts = (key) => animals.reduce((result, animal) => {
    result[animal[key]] = (result[animal[key]] || 0) + 1;
    return result;
  }, {});
  const average = (key) => animals.length
    ? Number((animals.reduce((sum, animal) => sum + animal[key], 0) / animals.length).toFixed(2))
    : 0;
  return {
    totalAnimals: animals.length,
    healthy: animals.filter((animal) => animal.health === 'HEALTHY').length,
    warning: animals.filter((animal) => animal.health === 'WARNING').length,
    critical: animals.filter((animal) => animal.health === 'CRITICAL').length,
    avgTemp: average('temp'),
    avgHR: average('hr'),
    speciesCounts: counts('species'),
    zoneCounts: counts('zoneId'),
    activitySeries: Array.from({ length: 7 }, (_, index) => ({
      date: new Date(Date.now() - (6 - index) * 86_400_000).toISOString().slice(0, 10),
      activeAnimals: animals.filter((animal) => animal.speed > 0).length,
    })),
  };
}

async function getInitialState() {
  const data = JSON.parse(await readFile(sampleDataPath, 'utf8'));
  data.zones = data.zones.map((zone) => ({
    ...zone,
    center: [zone.center.lat, zone.center.lng],
  }));
  data.analytics = getAnalytics(data.animals);
  data.center = [33.6844, 73.0479];
  data.simulation = { running: true };
  data.sampleMode = true;
  return data;
}

function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

const server = createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, 'http://localhost');
    if (requestUrl.pathname === '/index.html') {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }

    if (requestUrl.pathname !== '/') {
      const requestedPath = path.resolve(publicPath, `.${decodeURIComponent(requestUrl.pathname)}`);
      if (!requestedPath.startsWith(`${publicPath}${path.sep}`)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const contents = await readFile(requestedPath);
      const extension = path.extname(requestedPath);
      const contentType = {
        '.css': 'text/css; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
      }[extension] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(contents);
      return;
    }

    const initialState = await getInitialState();
    const html = await ejs.renderFile(path.join(viewsPath, 'index.ejs'), {
      initialState,
      initialStateJson: safeJson(initialState),
    });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch (error) {
    if (error.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    console.error('EJS sample server request failed:', error);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('The EJS sample could not render this page.');
  }
});

const port = Number(process.env.EJS_DEMO_PORT || 4174);
server.listen(port, () => {
  console.log(`WIS EJS sample is running at http://localhost:${port}`);
});
