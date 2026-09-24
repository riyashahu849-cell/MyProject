import { readConfig } from '../../backend/config/validate-config.js';
import { runHttpExperiment } from '../engine/http-experiment-runner/http-experiment-runner.js';
import { startLocalGateway } from '../gateway/local-gateway/start-gateway.js';
import { createWorkloadManifest } from '../traffic/workload-manifest/workload-manifest.js';
import { createWorkerManager } from '../workers/worker-manager/worker-manager.js';

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const config = readConfig();
const algorithmKey = argument('algorithm', 'round-robin');
const scenarioKey = argument('scenario', 'steady');
const seed = argument('seed', 'http-class-demo');
const requestRate = Number(argument('rate', '4'));
const durationMs = Number(argument('duration', '4000'));
const playbackSpeed = Number(argument('speed', '8'));
const servers = config.workerPorts.map((port, index) => ({
  id: `server-${index + 1}`,
  name: `Server ${index + 1}`,
  host: config.host,
  port,
  capacity: 2,
  weight: index + 1,
  enabled: true,
  health: 'healthy',
}));
const manager = createWorkerManager(servers);
let gateway;

try {
  await manager.startAll();
  gateway = await startLocalGateway({ host: config.host, port: config.gatewayPort, serverConfigs: servers });
  const manifest = createWorkloadManifest({ scenarioKey, seed, requestRate, durationMs, servers });
  const run = await runHttpExperiment({
    algorithmKey,
    manifest,
    gatewayUrl: `http://${config.host}:${config.gatewayPort}`,
    runtimeControl: manager,
    playbackSpeed,
  });
  console.log(`\nMeasured HTTP: ${algorithmKey} / ${scenarioKey} / seed ${seed}`);
  console.table(run.summary.perServer.map((server) => ({
    server: server.name,
    completed: server.completedCount,
    failedAttempts: server.failedAttempts,
    averageResponseMs: server.averageResponseMs,
  })));
  console.table({
    generated: run.summary.generatedRequests,
    completed: run.summary.completedRequests,
    failed: run.summary.failedRequests,
    medianResponseMs: run.summary.medianResponseMs,
    p95ResponseMs: run.summary.p95ResponseMs,
    availabilityPct: run.summary.availabilityPct,
  });
} finally {
  await gateway?.close();
  await manager.stopAll();
}
