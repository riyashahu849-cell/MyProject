import { describe, expect, it } from 'vitest';
import { runExperiment } from '../../../simulator/engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

describe('teaching scenarios', () => {
  it('shows Weighted Round Robin using unequal capacities', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'unequal-capacity', seed: 'weights', requestRate: 12 });
    const roundRobin = runExperiment({ algorithmKey: 'round-robin', manifest });
    const weighted = runExperiment({ algorithmKey: 'weighted-round-robin', manifest });
    expect(weighted.summary.imbalanceCoefficient).toBeGreaterThan(roundRobin.summary.imbalanceCoefficient);
    expect(weighted.summary.capacityNormalizedImbalanceCoefficient).toBeLessThan(roundRobin.summary.capacityNormalizedImbalanceCoefficient);
    expect(weighted.summary.p95ResponseMs).toBeLessThanOrEqual(roundRobin.summary.p95ResponseMs);
  });

  it('shows IP Hash preserving client affinity', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'sticky-clients', seed: 'affinity', requestRate: 8 });
    const roundRobin = runExperiment({ algorithmKey: 'round-robin', manifest });
    const ipHash = runExperiment({ algorithmKey: 'ip-hash', manifest });
    expect(ipHash.summary.affinityRatePct).toBe(100);
    expect(ipHash.summary.affinityRatePct).toBeGreaterThan(roundRobin.summary.affinityRatePct);
  });
});
