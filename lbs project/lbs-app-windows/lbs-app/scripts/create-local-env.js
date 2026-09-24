import { access, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';

const envPath = path.resolve('.env');
const examplePath = path.resolve('.env.example');

async function exists(file) {
  try { await access(file, constants.F_OK); return true; } catch { return false; }
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

async function setIsFree(set) {
  const ports = [set.apiPort, set.frontendPort, set.gatewayPort, ...set.workerPorts];
  return (await Promise.all(ports.map(isPortFree))).every(Boolean);
}

if (await exists(envPath)) {
  console.log('.env already exists; keeping the student\'s local port choices.');
} else {
  const candidates = [
    { apiPort: 3000, frontendPort: 5173, gatewayPort: 4000, workerPorts: [4101, 4102, 4103] },
    { apiPort: 3300, frontendPort: 5178, gatewayPort: 4300, workerPorts: [4301, 4302, 4303] },
    { apiPort: 3400, frontendPort: 5273, gatewayPort: 4400, workerPorts: [4401, 4402, 4403] },
  ];
  let selected;
  for (const candidate of candidates) {
    if (await setIsFree(candidate)) { selected = candidate; break; }
  }
  if (!selected) throw new Error('No complete local port set is available. Stop a conflicting app or choose ports in .env manually.');
  let content = await readFile(examplePath, 'utf8');
  content = content
    .replace(/^API_PORT=.*$/m, `API_PORT=${selected.apiPort}`)
    .replace(/^FRONTEND_PORT=.*$/m, `FRONTEND_PORT=${selected.frontendPort}`)
    .replace(/^GATEWAY_PORT=.*$/m, `GATEWAY_PORT=${selected.gatewayPort}`)
    .replace(/^WORKER_PORTS=.*$/m, `WORKER_PORTS=${selected.workerPorts.join(',')}`);
  await writeFile(envPath, content, { flag: 'wx' });
  console.log(`Created .env with local ports: UI ${selected.frontendPort}, API ${selected.apiPort}, gateway ${selected.gatewayPort}.`);
}

