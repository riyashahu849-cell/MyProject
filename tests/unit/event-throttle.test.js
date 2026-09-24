import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventThrottle } from '../../backend/realtime/event-throttle/event-throttle.js';

afterEach(() => vi.useRealTimers());

describe('realtime event throttle', () => {
  it('batches request events but publishes health immediately', () => {
    vi.useFakeTimers();
    const published = [];
    const throttle = createEventThrottle({ publish: (event) => published.push(event), batchMs: 100 });
    throttle.push({ runId: 'run-1', type: 'request.arrived', sequence: 1, simulationTimeMs: 10 });
    throttle.push({ runId: 'run-1', type: 'routing.decision', sequence: 2, simulationTimeMs: 11 });
    expect(published).toHaveLength(0);
    vi.advanceTimersByTime(100);
    expect(published[0]).toMatchObject({ schemaVersion: '1.0', runId: 'run-1', type: 'event.batch', sequence: 2, simulationTimeMs: 11 });
    expect(published[0].occurredAt).toBeTruthy();
    expect(published[0].events).toHaveLength(2);
    throttle.push({ runId: 'run-1', type: 'server.health_changed' });
    expect(published.at(-1).type).toBe('server.health_changed');
  });
});
