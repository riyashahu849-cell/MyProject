import { describe, expect, it } from 'vitest';
import { runExperiment } from '../../../simulator/engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

describe('failure and recovery', () => {
  it('stops new choices for the failed server and finishes the run', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'failure-recovery', seed: 'failure' });
    const run = runExperiment({ algorithmKey: 'round-robin', manifest });
    const healthEvents = run.events.filter((event) => event.type === 'server.health_changed');
    expect(healthEvents.map((event) => event.payload.health)).toEqual(['unhealthy', 'healthy']);
    expect(run.status).toBe('completed');
    expect(run.summary.completedRequests + run.summary.failedRequests).toBe(run.summary.generatedRequests);
    const failureTime = healthEvents[0].simulationTimeMs;
    const recoveryTime = healthEvents[1].simulationTimeMs;
    const badSelections = run.events.filter((event) => event.type === 'routing.decision'
      && event.simulationTimeMs > failureTime
      && event.simulationTimeMs < recoveryTime
      && event.payload.serverId === 'server-2');
    expect(badSelections).toHaveLength(0);
  });
});

