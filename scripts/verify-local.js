import process from 'node:process';
import { createServer } from 'node:net';
import { readConfig } from '../backend/config/validate-config.js';
import { createDatabasePool } from '../backend/db/client/database-pool.js';

const checks = [];

function report(name, ok, detail) {
  checks.push({ name, ok, detail });
  const marker = ok ? 'PASS' : 'FAIL';
  console.log(`${marker.padEnd(5)} ${name.padEnd(22)} ${detail}`);
}

let config;
try {
  config = readConfig();
  report('local configuration', true, `${config.host}:${config.apiPort}`);
} catch (error) {
  report('local configuration', false, error.message);
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
report('Node.js', nodeMajor >= 22, process.version);

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, config.host, () => server.close(() => resolve(true)));
  });
}

if (config) {
  const ports = [config.apiPort, config.frontendPort, config.gatewayPort, ...config.workerPorts];
  const availability = await Promise.all(ports.map(isPortFree));
  report('application ports', availability.every(Boolean), ports.map((port, index) => `${port}:${availability[index] ? 'free' : 'busy'}`).join(' '));
}

if (config) {
  const pool = createDatabasePool({ config, max: 1 });
  try {
    await pool.query('select 1 as ok');
    const database = decodeURIComponent(new URL(config.databaseUrl).pathname.replace(/^\//, ''));
    report('local database', true, `${config.databaseType}://${database} on 127.0.0.1`);
  } catch (error) {
    report('local database', false, `${config.databaseType}: ${error.message}`);
  } finally {
    await pool.end();
  }
}

if (checks.some((check) => !check.ok)) {
  process.exitCode = 1;
} else {
  console.log('\nLocal environment is ready.');
}
