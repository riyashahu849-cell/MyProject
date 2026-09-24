import { listAlgorithms } from '../algo/registry/algorithm-registry.js';
import { runExperiment } from '../simulator/engine/experiment-runner/experiment-runner.js';
import { listScenarios } from '../simulator/scenarios/scenario-registry.js';
import { createWorkloadManifest } from '../simulator/traffic/workload-manifest/workload-manifest.js';

const seed = process.argv.find((argument) => argument.startsWith('--seed='))?.split('=')[1] ?? 'documented-baseline-v1';
const results = [];
for (const scenario of listScenarios()) {
  const manifest = createWorkloadManifest({ scenarioKey: scenario.key, seed, requestRate: 8 });
  for (const algorithm of listAlgorithms()) {
    const run = runExperiment({ algorithmKey: algorithm.key, manifest });
    const summary = run.summary.comparisonWindow ?? run.summary;
    results.push({
      scenarioKey: scenario.key,
      algorithmKey: algorithm.key,
      manifestHash: manifest.hash,
      warmupMs: manifest.warmupMs,
      medianResponseMs: summary.medianResponseMs,
      p95ResponseMs: summary.p95ResponseMs,
      throughputRps: summary.throughputRps,
      availabilityPct: summary.availabilityPct,
      imbalanceCoefficient: summary.imbalanceCoefficient,
      capacityNormalizedImbalanceCoefficient: summary.capacityNormalizedImbalanceCoefficient,
      affinityRatePct: summary.affinityRatePct,
    });
  }
}

if (process.argv.includes('--json')) console.log(JSON.stringify({ seed, results }, null, 2));
else console.table(results);
