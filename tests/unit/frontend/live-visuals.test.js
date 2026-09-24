import { describe, expect, it } from 'vitest';
import { calculateLiveSummary } from '../../../frontend/src/components/live-summary/live-summary.js';
import { DEFAULT_SIMULATION_CAPACITY, prepareConfigurableServers } from '../../../frontend/src/components/server-config/server-config.js';
import { serverColor, serverProcessingState } from '../../../frontend/src/components/server-visual/server-visual.js';

describe('live simulation visual helpers', () => {
  it('uses the teaching weights 1 through 6 by default', () => {
    const configured = prepareConfigurableServers([
      { id: 'server-1', name: 'Atlas', port: 4101, weight: 2 },
      { id: 'server-2', name: 'Beacon', port: 4102, weight: 2 },
      { id: 'server-3', name: 'Comet', port: 4103, weight: 2 },
    ]);
    expect(configured.map((server) => server.weight)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(DEFAULT_SIMULATION_CAPACITY).toBe(2);
    expect(configured.map((server) => server.capacity)).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it('keeps server identity colors separate from processing state', () => {
    expect(new Set(Array.from({ length: 6 }, (_, index) => serverColor(index))).size).toBe(6);
    expect(serverProcessingState({ health: 'unhealthy' })).toBe('unavailable');
    expect(serverProcessingState({ health: 'healthy', latencyMultiplier: 4, queueDepth: 2 })).toBe('slow');
    expect(serverProcessingState({ health: 'healthy', queueDepth: 2 })).toBe('queued');
    expect(serverProcessingState({ health: 'healthy', activeConnections: 1 })).toBe('processing');
    expect(serverProcessingState({ health: 'healthy' })).toBe('idle');
  });

  it('derives an accumulating summary from metric samples', () => {
    const summary = calculateLiveSummary({
      simulationTimeMs: 2_000,
      system: { generatedRequests: 10, finalizedRequests: 6, completedRequests: 5, failedRequests: 1, activeConnections: 3, queueDepth: 1 },
      servers: [
        { name: 'Atlas', completedCount: 4, averageResponseMs: 100 },
        { name: 'Beacon', completedCount: 1, averageResponseMs: 200 },
      ],
    }, { active: 2, queued: 0 });

    expect(summary.progressPct).toBe(60);
    expect(summary.successPct).toBeCloseTo(83.33, 1);
    expect(summary.throughputRps).toBe(2.5);
    expect(summary.averageResponseMs).toBe(120);
    expect(summary.peakActive).toBe(3);
    expect(summary.peakQueued).toBe(1);
    expect(summary.leaderName).toBe('Atlas');
  });
});
