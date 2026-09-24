import { describe, expect, it } from 'vitest';
import { runExperiment } from '../../../simulator/engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

describe('long-run stability', () => {
  it('completes a configured 15-minute virtual experiment with no work left active', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'steady', seed: 'fifteen-minute-audit', durationMs: 900_000, requestRate: 0.5 });
    const run = runExperiment({ algorithmKey: 'round-robin', manifest });
    expect(manifest.requests).toHaveLength(450);
    expect(run.status).toBe('completed');
    expect(run.summary.completedRequests).toBe(450);
    expect(run.metricSamples.at(-1).system).toMatchObject({ activeConnections: 0, queueDepth: 0, finalizedRequests: 450 });
  });
});
