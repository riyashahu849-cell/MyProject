import { describe, expect, it } from 'vitest';
import { createAlgorithm, listAlgorithms } from '../../../algo/registry/algorithm-registry.js';
import { createSeededRandom } from '../../../simulator/traffic/seeded-random/seeded-random.js';

const servers = [
  { id: 's1', name: 'Server 1', health: 'healthy', enabled: true, weight: 1 },
  { id: 's2', name: 'Server 2', health: 'healthy', enabled: true, weight: 2 },
  { id: 's3', name: 'Server 3', health: 'healthy', enabled: true, weight: 3 },
];

describe('algorithm registry contract', () => {
  for (const metadata of listAlgorithms()) {
    it(`${metadata.name} selects only an eligible server and explains why`, () => {
      const algorithm = createAlgorithm(metadata.key, { random: createSeededRandom(42) });
      const decision = algorithm.selectServer({ request: { clientKey: 'client-a' }, servers });
      expect(decision.ok).toBe(true);
      expect(['s1', 's2', 's3']).toContain(decision.serverId);
      expect(decision.reason.length).toBeGreaterThan(10);
      algorithm.reset();
    });

    it(`${metadata.name} never chooses disabled or unhealthy servers`, () => {
      const algorithm = createAlgorithm(metadata.key, { random: createSeededRandom(42) });
      const decision = algorithm.selectServer({
        request: { clientKey: 'client-a' },
        servers: [
          { ...servers[0], health: 'unhealthy' },
          { ...servers[1], enabled: false },
          servers[2],
        ],
      });
      expect(decision.serverId).toBe('s3');
    });

    it(`${metadata.name} returns a typed result when no server is eligible`, () => {
      const algorithm = createAlgorithm(metadata.key, { random: createSeededRandom(42) });
      const decision = algorithm.selectServer({
        request: { clientKey: 'client-a' },
        servers: servers.map((server) => ({ ...server, health: 'unhealthy' })),
      });
      expect(decision).toMatchObject({ ok: false, error: { code: 'NO_HEALTHY_SERVER' } });
    });
  }
});

describe('Round Robin', () => {
  it('cycles and resets exactly', () => {
    const algorithm = createAlgorithm('round-robin');
    const choose = () => algorithm.selectServer({ servers }).serverId;
    expect([choose(), choose(), choose(), choose()]).toEqual(['s1', 's2', 's3', 's1']);
    algorithm.reset();
    expect(choose()).toBe('s1');
  });

  it('continues safely when the eligible server list changes', () => {
    const algorithm = createAlgorithm('round-robin');
    expect(algorithm.selectServer({ servers }).serverId).toBe('s1');
    const changed = algorithm.selectServer({ servers: [servers[1], servers[2]] });
    expect(['s2', 's3']).toContain(changed.serverId);
  });
});

describe('Weighted Round Robin', () => {
  it('honors a complete smooth 1:2:3 cycle', () => {
    const algorithm = createAlgorithm('weighted-round-robin');
    const counts = { s1: 0, s2: 0, s3: 0 };
    for (let index = 0; index < 60; index += 1) counts[algorithm.selectServer({ servers }).serverId] += 1;
    expect(counts).toEqual({ s1: 10, s2: 20, s3: 30 });
  });

  it('resets its smooth-weight state and rejects invalid weights', () => {
    const algorithm = createAlgorithm('weighted-round-robin');
    const sequence = () => Array.from({ length: 6 }, () => algorithm.selectServer({ servers }).serverId);
    const first = sequence();
    algorithm.reset();
    expect(sequence()).toEqual(first);
    expect(() => algorithm.selectServer({ servers: [{ ...servers[0], weight: 0 }] })).toThrow(/invalid weight/i);
  });
});

describe('Least Connections', () => {
  it('selects the lowest active count', () => {
    const decision = createAlgorithm('least-connections').selectServer({
      servers,
      metrics: { s1: { activeConnections: 3 }, s2: { activeConnections: 0 }, s3: { activeConnections: 2 } },
    });
    expect(decision.serverId).toBe('s2');
  });

  it('rotates deterministic ties and resets the tie cursor', () => {
    const algorithm = createAlgorithm('least-connections');
    const choose = () => algorithm.selectServer({ servers, metrics: {} }).serverId;
    expect([choose(), choose(), choose(), choose()]).toEqual(['s1', 's2', 's3', 's1']);
    algorithm.reset();
    expect(choose()).toBe('s1');
  });
});

describe('Least Response Time', () => {
  it('uses latency feedback on later decisions', () => {
    const algorithm = createAlgorithm('least-response-time');
    algorithm.onRequestComplete({ serverId: 's1', responseTimeMs: 500 });
    algorithm.onRequestComplete({ serverId: 's2', responseTimeMs: 20 });
    const decision = algorithm.selectServer({ servers });
    expect(decision.serverId).toBe('s2');
  });

  it('uses documented cold-start and active-load scores', () => {
    const algorithm = createAlgorithm('least-response-time');
    const decision = algorithm.selectServer({
      servers,
      metrics: { s1: { activeConnections: 2 }, s2: { activeConnections: 0 }, s3: { activeConnections: 1 } },
    });
    expect(decision.serverId).toBe('s2');
    expect(decision.scores).toEqual({ s1: 140, s2: 100, s3: 120 });
  });

  it('forgets learned response-time feedback after reset', () => {
    const algorithm = createAlgorithm('least-response-time');
    algorithm.onRequestComplete({ serverId: 's1', responseTimeMs: 5 });
    expect(algorithm.selectServer({ servers }).serverId).toBe('s1');
    algorithm.reset();
    expect(algorithm.selectServer({ servers }).scores).toEqual({ s1: 100, s2: 100, s3: 100 });
  });
});

describe('IP Hash', () => {
  it('keeps a client on the same server', () => {
    const algorithm = createAlgorithm('ip-hash');
    const choices = Array.from({ length: 5 }, () => algorithm.selectServer({ request: { clientKey: '10.0.0.8' }, servers }).serverId);
    expect(new Set(choices).size).toBe(1);
  });

  it('validates a missing client key', () => {
    const decision = createAlgorithm('ip-hash').selectServer({ request: {}, servers });
    expect(decision).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
  });

  it('spreads different client keys and remaps only to eligible members', () => {
    const algorithm = createAlgorithm('ip-hash');
    const choices = Array.from({ length: 20 }, (_, index) => algorithm.selectServer({ request: { clientKey: `client-${index}` }, servers }).serverId);
    expect(new Set(choices).size).toBeGreaterThan(1);
    const original = algorithm.selectServer({ request: { clientKey: 'membership-demo' }, servers }).serverId;
    const remaining = servers.filter((server) => server.id !== original);
    expect(remaining.map((server) => server.id)).toContain(algorithm.selectServer({ request: { clientKey: 'membership-demo' }, servers: remaining }).serverId);
  });
});

describe('Random', () => {
  it('replays the same sequence after reset', () => {
    const algorithm = createAlgorithm('random', { random: createSeededRandom('class-demo') });
    const run = () => Array.from({ length: 8 }, () => algorithm.selectServer({ servers }).serverId);
    const first = run();
    algorithm.reset();
    expect(run()).toEqual(first);
  });
});
