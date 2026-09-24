import { runExperiment } from '../engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../traffic/workload-manifest/workload-manifest.js';

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const algorithmKey = argument('algorithm', 'round-robin');
const scenarioKey = argument('scenario', 'steady');
const seed = argument('seed', 'class-demo');
const requestRate = Number(argument('rate', '6'));
const durationMs = Number(argument('duration', '8000'));
const manifest = createWorkloadManifest({ scenarioKey, seed, requestRate, durationMs });
const run = runExperiment({ algorithmKey, manifest });

console.log(`\n${algorithmKey} / ${scenarioKey} / seed ${seed}`);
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
  throughputRps: run.summary.throughputRps,
  availabilityPct: run.summary.availabilityPct,
  rawImbalance: run.summary.imbalanceCoefficient,
  capacityImbalance: run.summary.capacityNormalizedImbalanceCoefficient,
  affinityPct: run.summary.affinityRatePct,
});
