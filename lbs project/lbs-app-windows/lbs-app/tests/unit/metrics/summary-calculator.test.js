import { describe, expect, it } from 'vitest';
import { calculateSummary, coefficientOfVariation, percentile } from '../../../simulator/metrics/summary-calculator/summary-calculator.js';

describe('summary formulas', () => {
  it('calculates nearest-rank percentiles', () => {
    expect(percentile([10, 20, 30, 40], 0.5)).toBe(20);
    expect(percentile([10, 20, 30, 40], 0.95)).toBe(40);
  });

  it('reports zero imbalance for equal values', () => {
    expect(coefficientOfVariation([10, 10, 10])).toBe(0);
  });

  it('matches a hand-calculated four-request teaching fixture', () => {
    const finalResults = new Map([
      ['a', { status: 'completed', serverId: 's1', responseTimeMs: 100, queueWaitMs: 10, serviceTimeMs: 90, clientKey: 'client-x' }],
      ['b', { status: 'completed', serverId: 's1', responseTimeMs: 200, queueWaitMs: 20, serviceTimeMs: 180, clientKey: 'client-x' }],
      ['c', { status: 'completed', serverId: 's1', responseTimeMs: 300, queueWaitMs: 30, serviceTimeMs: 270, clientKey: 'client-y' }],
      ['d', { status: 'failed', errorCode: 'NO_HEALTHY_SERVER' }],
    ]);
    const summary = calculateSummary({
      manifest: { requests: [{}, {}, {}, {}] },
      finalResults,
      attemptResults: [{}, {}, {}, {}, {}],
      serverSnapshots: [
        { id: 's1', name: 'One', capacity: 1, failedAttempts: 0, averageResponseMs: 200, totalServiceMs: 600 },
        { id: 's2', name: 'Two', capacity: 1, failedAttempts: 0, averageResponseMs: 0, totalServiceMs: 0 },
      ],
      endTimeMs: 2000,
    });
    expect(summary).toMatchObject({
      generatedRequests: 4,
      completedRequests: 3,
      failedRequests: 1,
      retries: 1,
      meanResponseMs: 200,
      medianResponseMs: 200,
      p95ResponseMs: 300,
      maxResponseMs: 300,
      meanQueueWaitMs: 20,
      medianQueueWaitMs: 20,
      p95QueueWaitMs: 30,
      meanServiceMs: 180,
      medianServiceMs: 180,
      p95ServiceMs: 270,
      throughputRps: 1.5,
      errorRatePct: 25,
      availabilityPct: 75,
      imbalanceCoefficient: 1,
      capacityNormalizedImbalanceCoefficient: 1,
      affinityRatePct: 100,
      distribution: { s1: 3, s2: 0 },
    });
  });

  it('creates a separate post-warm-up comparison window', () => {
    const summary = calculateSummary({
      manifest: { warmupMs: 500, requests: [{ id: 'warm', arrivalTimeMs: 0 }, { id: 'measured', arrivalTimeMs: 1000 }] },
      finalResults: new Map([
        ['warm', { status: 'completed', serverId: 's1', responseTimeMs: 900 }],
        ['measured', { status: 'completed', serverId: 's1', responseTimeMs: 100 }],
      ]),
      attemptResults: [{ requestId: 'warm' }, { requestId: 'measured' }],
      serverSnapshots: [{ id: 's1', name: 'One', capacity: 1, failedAttempts: 0, averageResponseMs: 500, totalServiceMs: 1000 }],
      endTimeMs: 2000,
    });
    expect(summary.medianResponseMs).toBe(100);
    expect(summary.meanResponseMs).toBe(500);
    expect(summary.comparisonWindow).toMatchObject({ generatedRequests: 1, completedRequests: 1, medianResponseMs: 100, warmupMs: 0 });
  });
});
