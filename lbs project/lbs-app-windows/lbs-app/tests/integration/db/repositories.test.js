import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPostgresPool } from '../../../backend/db/client/postgres-pool.js';
import { runMigrations } from '../../../backend/db/migration-runner/run-migrations.js';
import { createRunRepository } from '../../../backend/db/repositories/run-repository/run-repository.js';
import { createServerRepository } from '../../../backend/db/repositories/server-repository/server-repository.js';
import { createRequestRepository } from '../../../backend/db/repositories/request-repository/request-repository.js';
import { createMetricRepository } from '../../../backend/db/repositories/metric-repository/metric-repository.js';
import { createServerEventRepository } from '../../../backend/db/repositories/server-event-repository/server-event-repository.js';
import { createComparisonRepository } from '../../../backend/db/repositories/comparison-repository/comparison-repository.js';
import { readConfig } from '../../../backend/config/validate-config.js';

const selectedConfig = readConfig();
describe.skipIf(selectedConfig.databaseType !== 'postgresql')('PostgreSQL repository integration', () => {
const adminPool = createPostgresPool();
const schema = `lbs_test_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
let pool;

beforeAll(async () => {
  await adminPool.query(`create schema ${schema}`);
  pool = createPostgresPool({ connectionString: selectedConfig.databaseUrl, options: `-c search_path=${schema}` });
  await runMigrations({ pool, logger: { log() {} } });
});

afterAll(async () => {
  await pool?.end();
  await adminPool.query(`drop schema if exists ${schema} cascade`);
  await adminPool.end();
});

  it('exercises every repository against an isolated migrated schema', async () => {
    const serverRepository = createServerRepository(pool);
    const runRepository = createRunRepository(pool);
    const requestRepository = createRequestRepository(pool);
    const metricRepository = createMetricRepository(pool);
    const serverEventRepository = createServerEventRepository(pool);
    const comparisonRepository = createComparisonRepository(pool);
    await serverRepository.upsert({ id: 'server-1', name: 'Atlas', host: '127.0.0.1', port: 4101, weight: 1, capacity: 1, enabled: true });
    expect(await serverRepository.list()).toHaveLength(1);

    const id = randomUUID();
    await runRepository.create({
      id,
      name: 'Repository test',
      algorithmKey: 'round-robin',
      scenarioKey: 'steady',
      runtimeMode: 'virtual',
      seed: 'test',
      status: 'running',
      manifestHash: 'abc',
      config: {},
      appVersion: 'test',
    }, [{ id: 'server-1', name: 'Atlas', weight: 1, capacity: 1, health: 'healthy', enabled: true }]);

    await requestRepository.insertBatch(id, [{
      requestId: 'request-1', sequence: 1, attempt: 1, clientKey: 'client-a', serverId: 'server-1', status: 'completed',
      arrivedAtMs: 0, queuedAtMs: 0, startedAtMs: 0, finishedAtMs: 25, queueWaitMs: 0, serviceTimeMs: 25, responseTimeMs: 25,
    }]);
    await metricRepository.insertSamples(id, [{
      simulationTimeMs: 1000,
      servers: [{ id: 'server-1', activeConnections: 0, queueDepth: 0, simulatedCpuPct: 25, simulatedMemoryPct: 20, completedCount: 1, failedAttempts: 0, averageResponseMs: 25 }],
    }]);
    await serverEventRepository.insertBatch(id, [{ type: 'server.health_changed', simulationTimeMs: 500, payload: { serverId: 'server-1', health: 'unhealthy' } }]);

    await runRepository.finalize(id, 'completed', { completedRequests: 1 });
    const stored = await runRepository.get(id);
    expect(stored.status).toBe('completed');
    expect(stored.summary_json.completedRequests).toBe(1);
    expect(stored.servers).toHaveLength(1);
    expect(await requestRepository.listForRun(id)).toHaveLength(1);
    expect(await metricRepository.listForRun(id)).toHaveLength(1);
    expect(await serverEventRepository.listForRun(id)).toHaveLength(1);

    const comparisonId = randomUUID();
    await comparisonRepository.create({
      id: comparisonId,
      scenarioKey: 'steady',
      seed: 'test',
      workloadHash: 'shared-hash',
      algorithmKeys: ['round-robin', 'random'],
      status: 'running',
      config: { requestRate: 2 },
    });
    await comparisonRepository.finalize(comparisonId, 'completed', { results: [] });
    expect(await comparisonRepository.get(comparisonId)).toMatchObject({ status: 'completed', workload_hash: 'shared-hash' });

    const interruptedId = randomUUID();
    await runRepository.create({
      id: interruptedId, name: 'Interrupted test', algorithmKey: 'random', scenarioKey: 'steady', runtimeMode: 'virtual', seed: 'test',
      status: 'running', manifestHash: 'interrupted-hash', config: {}, appVersion: 'test',
    }, [{ id: 'server-1', name: 'Atlas', weight: 1, capacity: 1, health: 'healthy', enabled: true }]);
    expect(await runRepository.markInterrupted()).toContain(interruptedId);
    expect(await runRepository.get(interruptedId)).toMatchObject({ status: 'interrupted' });
  });
});
