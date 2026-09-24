import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../backend/app/create-app.js';
import { createPostgresPool } from '../../../backend/db/client/postgres-pool.js';
import { runMigrations } from '../../../backend/db/migration-runner/run-migrations.js';
import { createEventPublisher } from '../../../backend/realtime/event-publisher/event-publisher.js';
import { createComparisonService } from '../../../backend/services/comparison-service/comparison-service.js';
import { createRunService } from '../../../backend/services/run-service/run-service.js';
import { createServerService } from '../../../backend/services/server-service/server-service.js';
import { readConfig } from '../../../backend/config/validate-config.js';

const selectedConfig = readConfig();
describe.skipIf(selectedConfig.databaseType !== 'postgresql')('PostgreSQL REST API integration', () => {
const adminPool = createPostgresPool();
const schema = `lbs_test_api_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
let pool;
let app;

beforeAll(async () => {
  await adminPool.query(`create schema ${schema}`);
  pool = createPostgresPool({ connectionString: selectedConfig.databaseUrl, options: `-c search_path=${schema}` });
  await runMigrations({ pool, logger: { log() {} } });
  const publisher = createEventPublisher();
  const runService = createRunService({ pool, eventPublisher: publisher });
  const services = {
    runService,
    comparisonService: createComparisonService({ pool, runService, eventPublisher: publisher }),
    serverService: createServerService(pool),
  };
  app = createApp({ pool, services });
});

afterAll(async () => {
  await pool?.end();
  await adminPool.query(`drop schema if exists ${schema} cascade`);
  await adminPool.end();
});

  it('reports local database health and metadata', async () => {
    expect((await request(app).get('/api/health')).body).toMatchObject({ status: 'ready', localOnly: true });
    expect((await request(app).get('/api/algorithms')).body.algorithms).toHaveLength(6);
    expect((await request(app).get('/api/scenarios')).body.scenarios).toHaveLength(7);
    expect((await request(app).get('/api/servers')).body).toEqual({ servers: [] });
  });

  it('validates server input and emits the declared output shape', async () => {
    const rejected = await request(app).put('/api/servers/student-a').send({
      id: 'student-a', name: 'Student A', host: '192.0.2.1', port: 5101, capacity: 1, weight: 1, enabled: true,
    });
    expect(rejected.status).toBe(400);
    const saved = await request(app).put('/api/servers/student-a').send({
      id: 'student-a', name: 'Student A', host: '127.0.0.1', port: 5101, capacity: 2, weight: 1.5, enabled: true,
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ server: { id: 'student-a', host: '127.0.0.1', weight: 1.5 } });
    expect((await request(app).get('/api/servers')).body.servers).toHaveLength(1);
  });

  it('validates and starts a run', async () => {
    const invalid = await request(app).post('/api/runs').send({ algorithmKey: 'unknown', scenarioKey: 'steady' });
    expect(invalid.status).toBe(400);
    const response = await request(app).post('/api/runs').send({
      algorithmKey: 'round-robin',
      scenarioKey: 'steady',
      durationMs: 1000,
      requestRate: 2,
      seed: randomUUID(),
      playbackSpeed: 20,
      servers: [
        { id: 'student-a', name: 'Student A', host: '127.0.0.1', port: 5101, capacity: 1, weight: 1, enabled: true },
        { id: 'student-b', name: 'Student B', host: '127.0.0.1', port: 5102, capacity: 3, weight: 2, enabled: true },
      ],
    });
    expect(response.status).toBe(202);
    expect(response.body.run.id).toBeTruthy();
    const id = response.body.run.id;
    let stored;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      stored = await request(app).get(`/api/runs/${id}`);
      if (stored.body.run?.status === 'completed') break;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    expect(stored.body.run.status).toBe('completed');
    expect(stored.body.run.summary.completedRequests).toBe(2);
    expect(stored.body.run.servers).toHaveLength(2);
    expect(stored.body.run.config.environment.node).toMatch(/^v/);
    const restartedService = createRunService({ pool, eventPublisher: createEventPublisher() });
    expect(await restartedService.get(id)).toMatchObject({ id, status: 'completed' });
    const jsonExport = await request(app).get(`/api/runs/${id}/export?format=json`);
    expect(jsonExport.status).toBe(200);
    expect(jsonExport.body).toMatchObject({ id, appVersion: '0.1.0', algorithmKey: 'round-robin' });
    const csvExport = await request(app).get(`/api/runs/${id}/export?format=csv`);
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain('units');
    expect(csvExport.text).toContain('responseTime');
  });

  it('stops a pending run without leaving it running', async () => {
    const started = await request(app).post('/api/runs').send({ algorithmKey: 'round-robin', scenarioKey: 'steady', durationMs: 5000, requestRate: 10 });
    const id = started.body.run.id;
    expect((await request(app).post(`/api/runs/${id}/stop`).send({})).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await request(app).get(`/api/runs/${id}`)).body.run.status).toBe('stopped');
  });

  it('rejects duplicate algorithms in a comparison', async () => {
    const response = await request(app).post('/api/comparisons').send({
      scenarioKey: 'steady',
      algorithmKeys: ['round-robin', 'round-robin'],
    });
    expect(response.status).toBe(400);
    expect(response.body.error.issues[0].message).toMatch(/only once/i);
  });

  it('cancels a comparison cleanly between algorithm runs', async () => {
    const started = await request(app).post('/api/comparisons').send({
      scenarioKey: 'variable-duration',
      durationMs: 1000,
      requestRate: 2,
      algorithmKeys: ['round-robin', 'weighted-round-robin', 'least-connections', 'least-response-time', 'ip-hash', 'random'],
    });
    const id = started.body.comparison.id;
    const savedManifest = await pool.query('select workload_hash, config_json from comparison_runs where id=$1', [id]);
    expect(savedManifest.rows[0].config_json.workloadManifest.hash).toBe(savedManifest.rows[0].workload_hash);
    expect((await request(app).post(`/api/comparisons/${id}/stop`).send({})).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 180));
    const comparison = (await request(app).get(`/api/comparisons/${id}`)).body.comparison;
    expect(comparison.status).toBe('stopped');
    expect(comparison.completed).toBe(0);
  });

  it('returns structured 404 errors', async () => {
    const response = await request(app).get('/api/missing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('reports a structured service-unavailable response when the database is offline', async () => {
    const unavailable = createApp({
      pool: { query: async () => { throw new Error('database offline'); } },
      services: { runService: {}, comparisonService: {}, serverService: {} },
    });
    const response = await request(unavailable).get('/api/health');
    expect(response.status).toBe(503);
    expect(response.body.error).toMatchObject({ code: 'DATABASE_UNAVAILABLE', message: 'database offline' });
  });
});
