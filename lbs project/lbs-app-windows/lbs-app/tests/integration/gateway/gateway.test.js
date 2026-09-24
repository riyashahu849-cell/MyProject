import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHealthChecker } from '../../../simulator/gateway/health-checker/health-checker.js';
import { startLocalGateway } from '../../../simulator/gateway/local-gateway/start-gateway.js';
import { createWorkerManager } from '../../../simulator/workers/worker-manager/worker-manager.js';
import { runHttpExperiment } from '../../../simulator/engine/http-experiment-runner/http-experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.once('error', reject);
  });
}

let manager;
let gateway;
let servers;

beforeAll(async () => {
  servers = [
    { id: 'server-1', name: 'One', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
    { id: 'server-2', name: 'Two', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
  ];
  manager = createWorkerManager(servers);
  await manager.startAll();
  const healthChecker = createHealthChecker(servers, { intervalMs: 80, failureThreshold: 1, recoveryThreshold: 1 });
  gateway = await startLocalGateway({ port: 0, serverConfigs: servers, healthChecker });
});

afterAll(async () => {
  await gateway?.close();
  await manager?.stopAll();
});

describe('localhost HTTP gateway', () => {
  it('reports an actionable error when a worker port is occupied', async () => {
    const occupied = createServer((request, response) => response.end(JSON.stringify({ status: 'healthy', workerId: 'someone-else' })));
    await new Promise((resolve) => occupied.listen(0, '127.0.0.1', resolve));
    const port = occupied.address().port;
    const conflictingManager = createWorkerManager([{ id: 'conflict-worker', name: 'Conflict', host: '127.0.0.1', port, capacity: 1, weight: 1 }]);
    try {
      await expect(conflictingManager.startAll()).rejects.toThrow(new RegExp(`Worker conflict-worker.*${port}|EADDRINUSE`, 'i'));
    } finally {
      await conflictingManager.stopAll();
      await new Promise((resolve) => occupied.close(resolve));
    }
  });

  it('routes actual work and returns the selected worker', async () => {
    const response = await fetch(`http://127.0.0.1:${gateway.port}/route`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ algorithmKey: 'round-robin', requestId: 'request-a', serviceTimeMs: 5 }),
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(['server-1', 'server-2']).toContain(body.result.workerId);
  });

  it('returns an explicit service-unavailable response when no worker is healthy', async () => {
    const isolatedServers = [
      { id: 'down-1', name: 'Down One', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
      { id: 'down-2', name: 'Down Two', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
    ];
    const checker = createHealthChecker(isolatedServers, { intervalMs: 60_000, failureThreshold: 1, recoveryThreshold: 1 });
    let isolatedGateway;
    try {
      isolatedGateway = await startLocalGateway({ port: 0, serverConfigs: isolatedServers, healthChecker: checker });
      checker.markUnhealthy('down-1');
      checker.markUnhealthy('down-2');
      const response = await fetch(`http://127.0.0.1:${isolatedGateway.port}/route`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ algorithmKey: 'round-robin', requestId: 'no-capacity', serviceTimeMs: 5 }),
      });
      expect(response.status).toBe(503);
      expect((await response.json()).error.code).toBe('NO_HEALTHY_SERVER');
    } finally {
      await isolatedGateway?.close();
    }
  });

  it('exposes worker health/metrics and rejects invalid local work input', async () => {
    const workerUrl = `http://127.0.0.1:${servers[0].port}`;
    expect(await (await fetch(`${workerUrl}/health`)).json()).toMatchObject({ status: 'healthy', workerId: 'server-1' });
    const invalid = await fetch(`${workerUrl}/work`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestId: 'invalid', serviceTimeMs: 0 }),
    });
    expect(invalid.status).toBe(400);
    expect((await (await fetch(`${workerUrl}/metrics`)).json()).id).toBe('server-1');
  });

  it('completes a measured HTTP-mode experiment', async () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'steady', seed: 'http-test', durationMs: 1000, requestRate: 2, servers });
    const run = await runHttpExperiment({ algorithmKey: 'least-connections', manifest, gatewayUrl: `http://127.0.0.1:${gateway.port}`, playbackSpeed: 20, runId: 'http-test' });
    expect(run.summary.completedRequests).toBe(2);
    expect(run.summary.metricSource).toBe('measured-http-timing');
    expect(run.events.some((event) => event.type === 'routing.decision')).toBe(true);
    const closedSession = await (await fetch(`http://127.0.0.1:${gateway.port}/servers?sessionId=http-test`)).json();
    expect(closedSession.servers.every((server) => server.completedCount === 0)).toBe(true);
  });

  it('resets seeded algorithm state between isolated HTTP run sessions', async () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'steady', seed: 'session-isolation', durationMs: 1000, requestRate: 4, servers });
    const first = await runHttpExperiment({ algorithmKey: 'random', manifest, gatewayUrl: `http://127.0.0.1:${gateway.port}`, playbackSpeed: 20, runId: 'session-one' });
    const second = await runHttpExperiment({ algorithmKey: 'random', manifest, gatewayUrl: `http://127.0.0.1:${gateway.port}`, playbackSpeed: 20, runId: 'session-two' });
    expect(second.finalResults.map((result) => result.serverId)).toEqual(first.finalResults.map((result) => result.serverId));
  });

  it('cancels a measured experiment without reporting completion', async () => {
    const controller = new AbortController();
    const manifest = createWorkloadManifest({ scenarioKey: 'steady', seed: 'http-stop', durationMs: 5000, requestRate: 10, servers });
    const pending = runHttpExperiment({
      algorithmKey: 'round-robin',
      manifest,
      gatewayUrl: `http://127.0.0.1:${gateway.port}`,
      playbackSpeed: 1,
      runId: 'http-stop',
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 30);
    const run = await pending;
    expect(run.status).toBe('stopped');
    expect(run.events.some((event) => event.type === 'run.completed')).toBe(false);
    expect(run.summary.generatedRequests).toBe(manifest.requests.length);
  });

  it('retries one safe HTTP request on a different worker and counts the attempt', async () => {
    const retryServers = [
      { id: 'retry-1', name: 'Retry One', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
      { id: 'retry-2', name: 'Retry Two', host: '127.0.0.1', port: await freePort(), capacity: 1, weight: 1 },
    ];
    const retryManager = createWorkerManager(retryServers);
    let retryGateway;
    try {
      await retryManager.startAll();
      const checker = createHealthChecker(retryServers, { intervalMs: 60_000, failureThreshold: 2, recoveryThreshold: 1 });
      retryGateway = await startLocalGateway({ port: 0, serverConfigs: retryServers, healthChecker: checker });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await retryManager.fail('retry-1');
      const manifest = createWorkloadManifest({ scenarioKey: 'steady', seed: 'retry-accounting', durationMs: 1000, requestRate: 1, servers: retryServers });
      const run = await runHttpExperiment({ algorithmKey: 'round-robin', manifest, gatewayUrl: `http://127.0.0.1:${retryGateway.port}`, playbackSpeed: 20, runId: 'retry-accounting' });
      expect(run.summary).toMatchObject({ completedRequests: 1, totalAttempts: 2, retries: 1, availabilityPct: 100 });
      expect(run.events.some((event) => event.type === 'request.retried')).toBe(true);
      expect(run.finalResults[0]).toMatchObject({ serverId: 'retry-2', attempt: 2 });
    } finally {
      await retryGateway?.close();
      await retryManager.stopAll();
    }
  });

  it('detects a failed worker, avoids it, and recovers it', async () => {
    await manager.fail('server-1');
    await new Promise((resolve) => setTimeout(resolve, 180));
    const health = await (await fetch(`http://127.0.0.1:${gateway.port}/servers`)).json();
    expect(health.servers.find((server) => server.id === 'server-1').health).toBe('unhealthy');
    const response = await fetch(`http://127.0.0.1:${gateway.port}/route`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ algorithmKey: 'round-robin', requestId: 'request-b', serviceTimeMs: 5 }),
    });
    expect((await response.json()).result.workerId).toBe('server-2');
    await manager.recover('server-1');
    await new Promise((resolve) => setTimeout(resolve, 180));
    const recovered = await (await fetch(`http://127.0.0.1:${gateway.port}/servers`)).json();
    expect(recovered.servers.find((server) => server.id === 'server-1').health).toBe('healthy');
  });
});
