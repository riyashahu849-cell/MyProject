import { describe, expect, it } from 'vitest';
import { runExperiment } from '../../../simulator/engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

describe('deterministic comparison', () => {
  it('replays identical virtual results for the same manifest', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'variable-duration', seed: 'repeat-me' });
    const first = runExperiment({ algorithmKey: 'least-connections', manifest, runId: 'first' });
    const second = runExperiment({ algorithmKey: 'least-connections', manifest, runId: 'second' });
    expect(second.summary).toEqual(first.summary);
    expect(second.finalResults).toEqual(first.finalResults);
  });
});

