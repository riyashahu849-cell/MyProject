import { describe, expect, it } from 'vitest';
import { createHealthChecker } from '../../../simulator/gateway/health-checker/health-checker.js';

describe('HTTP worker health state machine', () => {
  it('uses consecutive thresholds and emits each transition once', () => {
    const changes = [];
    const checker = createHealthChecker(
      [{ id: 'server-1', host: '127.0.0.1', port: 4101 }],
      { failureThreshold: 2, recoveryThreshold: 2, onChange: (event) => changes.push({ serverId: event.serverId, health: event.health }) },
    );
    checker.recordFailure('server-1');
    expect(checker.snapshots()[0].health).toBe('suspected');
    checker.recordFailure('server-1');
    checker.recordFailure('server-1');
    expect(checker.snapshots()[0].health).toBe('unhealthy');
    checker.recordSuccess('server-1');
    expect(checker.snapshots()[0].health).toBe('recovering');
    checker.recordSuccess('server-1');
    checker.recordSuccess('server-1');
    expect(checker.snapshots()[0].health).toBe('healthy');
    expect(changes).toEqual([
      { serverId: 'server-1', health: 'suspected' },
      { serverId: 'server-1', health: 'unhealthy' },
      { serverId: 'server-1', health: 'recovering' },
      { serverId: 'server-1', health: 'healthy' },
    ]);
  });

  it('accepts authoritative manual stop/restart transitions', () => {
    const changes = [];
    const checker = createHealthChecker([{ id: 'server-1', host: '127.0.0.1', port: 4101 }], { onChange: (event) => changes.push(event.health) });
    checker.markUnhealthy('server-1');
    checker.markUnhealthy('server-1');
    checker.markHealthy('server-1');
    expect(changes).toEqual(['unhealthy', 'healthy']);
  });
});
