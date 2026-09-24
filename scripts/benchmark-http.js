import { readConfig } from '../backend/config/validate-config.js';
import { runHttpExperiment } from '../simulator/engine/http-experiment-runner/http-experiment-runner.js';
import { startLocalGateway } from '../simulator/gateway/local-gateway/start-gateway.js';
import { createWorkloadManifest } from '../simulator/traffic/workload-manifest/workload-manifest.js';
import { createWorkerManager } from '../simulator/workers/worker-manager/worker-manager.js';

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const config = readConfig();
const algorithmKey = argument('algorithm', 'round-robin');
const scenarioKey = argument('scenario', 'steady');
const seed = argument('seed', 'http-benchmark-v1');
const repeats = Math.max(3, Math.min(9, Number(argument('repeats', '3'))));
const requestRate = Number(argument('rate', '4'));
const durationMs = Number(argument('duration', '4000'));
const playbackSpeed = Number(argument('speed', '1'));
const servers = config.workerPorts.map((port, index) => ({ id: `server-${index + 1}`, name: `Server ${index + 1}`, host: config.host, port, capacity: 2, weight: 2, enabled: true, health: 'healthy' }));
const manager = createWorkerManager(servers);
let gateway;

try {
  await manager.startAll();
  gateway = await startLocalGateway({ host: config.host, port: config.gatewayPort, serverConfigs: servers });
  const manifest = createWorkloadManifest({ scenarioKey, seed, requestRate, durationMs, servers });
  const results = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    const run = await runHttpExperiment({
      algorithmKey,
      manifest,
      gatewayUrl: `http://${config.host}:${config.gatewayPort}`,
      runtimeControl: manager,
      playbackSpeed,
      runId: `http-benchmark-${repeat}`,
    });
    results.push({
      repeat,
      medianResponseMs: run.summary.medianResponseMs,
      p95ResponseMs: run.summary.p95ResponseMs,
      throughputRps: run.summary.throughputRps,
      availabilityPct: run.summary.availabilityPct,
    });
  }
  console.log(`\nMeasured HTTP benchmark · ${algorithmKey} · ${scenarioKey} · ${manifest.hash.slice(0, 12)} · seed ${seed}`);
  console.table(results);
  console.table({
    repeats,
    medianOfMedianResponseMs: median(results.map((result) => result.medianResponseMs)),
    medianP95ResponseMs: median(results.map((result) => result.p95ResponseMs)),
    medianThroughputRps: median(results.map((result) => result.throughputRps)),
    medianAvailabilityPct: median(results.map((result) => result.availabilityPct)),
  });
} finally {
  await gateway?.close();
  await manager.stopAll();
}
