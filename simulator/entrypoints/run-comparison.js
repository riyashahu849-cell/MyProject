import { listAlgorithms } from '../../algo/registry/algorithm-registry.js';
import { runExperiment } from '../engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../traffic/workload-manifest/workload-manifest.js';

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const scenarioKey = argument('scenario', 'variable-duration');
const seed = argument('seed', 'class-demo');
const requestRate = Number(argument('rate', '8'));
const durationMs = Number(argument('duration', '8000'));
const selected = argument('algorithms', listAlgorithms().map(({ key }) => key).join(',')).split(',');
const manifest = createWorkloadManifest({ scenarioKey, seed, requestRate, durationMs });
const results = selected.map((algorithmKey) => runExperiment({ algorithmKey, manifest }));

console.log(`\nSame workload: ${manifest.hash.slice(0, 12)} / ${scenarioKey} / seed ${seed}`);
console.table(results.map((run) => ({
  algorithm: run.algorithmKey,
  medianMs: run.summary.medianResponseMs,
  p95Ms: run.summary.p95ResponseMs,
  throughputRps: run.summary.throughputRps,
  availabilityPct: run.summary.availabilityPct,
  rawImbalance: run.summary.imbalanceCoefficient,
  capacityImbalance: run.summary.capacityNormalizedImbalanceCoefficient,
  affinityPct: run.summary.affinityRatePct,
})));
