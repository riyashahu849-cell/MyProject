import { describe, expect, it } from 'vitest';
import { createWorkloadManifest, loadWorkloadManifest, serializeWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';

describe('workload manifest', () => {
  it('is repeatable for each scenario', () => {
    for (const scenarioKey of ['steady', 'burst', 'unequal-capacity', 'variable-duration', 'slow-server', 'failure-recovery', 'sticky-clients']) {
      const first = createWorkloadManifest({ scenarioKey, seed: 'same' });
      const second = createWorkloadManifest({ scenarioKey, seed: 'same' });
      expect(second.hash).toBe(first.hash);
      expect(second.requests).toEqual(first.requests);
    }
  });

  it('changes when the seed changes', () => {
    expect(createWorkloadManifest({ seed: 'a' }).hash).not.toBe(createWorkloadManifest({ seed: 'b' }).hash);
  });

  it('round-trips a saved manifest and rejects altered contents', () => {
    const manifest = createWorkloadManifest({ scenarioKey: 'sticky-clients', seed: 'saved-class' });
    expect(loadWorkloadManifest(serializeWorkloadManifest(manifest))).toEqual(manifest);
    const altered = { ...manifest, requests: manifest.requests.slice(1) };
    expect(() => loadWorkloadManifest(altered)).toThrow(/hash does not match/i);
  });

  it('generates the exact documented request and event timelines', () => {
    const expectedCounts = {
      steady: 8,
      burst: 18,
      'unequal-capacity': 8,
      'variable-duration': 8,
      'slow-server': 8,
      'failure-recovery': 8,
      'sticky-clients': 8,
    };
    for (const [scenarioKey, expectedCount] of Object.entries(expectedCounts)) {
      const manifest = createWorkloadManifest({ scenarioKey, seed: 'count-audit', durationMs: 2000, requestRate: 4 });
      expect(manifest.requests, scenarioKey).toHaveLength(expectedCount);
      expect(manifest.requests.map((request) => request.sequence), scenarioKey).toEqual(Array.from({ length: expectedCount }, (_, index) => index + 1));
      expect(manifest.requests.every((request) => request.arrivalTimeMs >= 0 && request.arrivalTimeMs < 2000), scenarioKey).toBe(true);
    }
    expect(createWorkloadManifest({ scenarioKey: 'failure-recovery', durationMs: 2000 }).serverEvents).toEqual([
      { timeMs: 600, type: 'fail', serverId: 'server-2' },
      { timeMs: 1400, type: 'recover', serverId: 'server-2' },
    ]);
    expect(createWorkloadManifest({ scenarioKey: 'slow-server', durationMs: 2000 }).serverEvents).toEqual([
      { timeMs: 600, type: 'slow', serverId: 'server-2', multiplier: 4 },
      { timeMs: 1500, type: 'normal', serverId: 'server-2', multiplier: 1 },
    ]);
  });
});
