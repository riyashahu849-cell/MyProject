import { describe, expect, it } from 'vitest';
import { createVirtualServer } from '../../../simulator/server/virtual-server/virtual-server.js';

function request(id, serviceTimeMs = 10) {
  return { id, attemptId: `${id}:1`, attempt: 1, serviceTimeMs, originalArrivalTimeMs: 0 };
}

describe('virtual server queue and health', () => {
  it('separates queued work from active work and starts it in FIFO order', () => {
    const server = createVirtualServer({ id: 'server-1', capacity: 1 });
    expect(server.accept(request('a'), 0).queued).toBe(false);
    expect(server.accept(request('b'), 2).queued).toBe(true);
    expect(server.snapshot()).toMatchObject({ runningCount: 1, queueDepth: 1, activeConnections: 2 });
    const completion = server.complete('a:1', 10);
    expect(completion.started[0].request.id).toBe('b');
    expect(completion.started[0].startTimeMs).toBe(10);
    expect(server.snapshot()).toMatchObject({ runningCount: 1, queueDepth: 0, completedCount: 1 });
  });

  it('rejects overflow when a bounded queue is full', () => {
    const server = createVirtualServer({ id: 'server-1', capacity: 1, maxQueueDepth: 1 });
    server.accept(request('a'), 0);
    server.accept(request('b'), 1);
    expect(server.accept(request('c'), 2)).toMatchObject({ accepted: false, reason: 'QUEUE_FULL' });
  });

  it('drains active and queued work on failure and accepts work after recovery', () => {
    const server = createVirtualServer({ id: 'server-1', capacity: 1 });
    server.accept(request('a'), 0);
    server.accept(request('b'), 1);
    expect(server.fail().map((entry) => entry.request.id)).toEqual(['a', 'b']);
    expect(server.accept(request('c'), 2).accepted).toBe(false);
    server.recover(3);
    expect(server.accept(request('c'), 3).accepted).toBe(true);
  });
});
