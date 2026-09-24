import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workerFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../http-worker/http-worker.js');

async function waitUntilReady(server, child, timeoutMs = 8_000) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`Worker ${server.id} exited before becoming ready on ${server.port}`);
    try {
      const response = await fetch(`http://${server.host}:${server.port}/health`, { signal: AbortSignal.timeout(500) });
      const body = response.ok ? await response.json() : null;
      if (response.ok && body?.workerId === server.id) return;
      lastError = new Error(`port ${server.port} answered for a different service`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error(`Worker ${server.id} did not start on ${server.port}: ${lastError?.message ?? 'timeout'}`);
}

export function createWorkerManager(serverConfigs) {
  if (!Array.isArray(serverConfigs) || !serverConfigs.length || serverConfigs.some((server) => server.host !== '127.0.0.1')) throw new Error('Worker manager accepts only 127.0.0.1 worker definitions.');
  const children = new Map();

  async function startOne(server) {
    if (children.has(server.id)) return children.get(server.id);
    const child = spawn(process.execPath, [workerFile], {
      env: {
        ...process.env,
        HOST: server.host ?? '127.0.0.1',
        WORKER_ID: server.id,
        WORKER_PORT: String(server.port),
        WORKER_CAPACITY: String(server.capacity ?? 2),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const record = { child, server, status: 'starting', stderr: '' };
    children.set(server.id, record);
    child.stderr.on('data', (chunk) => { record.stderr += chunk.toString(); });
    child.on('exit', () => {
      record.status = 'stopped';
      if (children.get(server.id)?.child === child) children.delete(server.id);
    });
    try {
      await waitUntilReady(server, child);
      record.status = 'running';
      return record;
    } catch (error) {
      child.kill('SIGTERM');
      children.delete(server.id);
      throw new Error(`${error.message}${record.stderr ? `\n${record.stderr}` : ''}`);
    }
  }

  async function stopOne(id) {
    const record = children.get(id);
    if (!record) return false;
    await new Promise((resolve) => {
      const timer = setTimeout(() => { record.child.kill('SIGKILL'); resolve(); }, 2_000);
      record.child.once('exit', () => { clearTimeout(timer); resolve(); });
      record.child.kill('SIGTERM');
    });
    children.delete(id);
    return true;
  }

  return {
    async startAll() {
      for (const server of serverConfigs) await startOne(server);
      return this.status();
    },
    start: (id) => {
      const server = serverConfigs.find((item) => item.id === id);
      if (!server) throw new Error(`Unknown worker ${id}`);
      return startOne(server);
    },
    fail: stopOne,
    recover: (id) => {
      const server = serverConfigs.find((item) => item.id === id);
      if (!server) throw new Error(`Unknown worker ${id}`);
      return startOne(server);
    },
    async stopAll() {
      for (const id of [...children.keys()]) await stopOne(id);
    },
    status() {
      return serverConfigs.map((server) => ({ ...server, processStatus: children.get(server.id)?.status ?? 'stopped', pid: children.get(server.id)?.child.pid ?? null }));
    },
  };
}
