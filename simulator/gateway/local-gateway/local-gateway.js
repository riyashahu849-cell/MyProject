import express from 'express';
import { createAlgorithm } from '../../../algo/registry/algorithm-registry.js';
import { createSeededRandom } from '../../traffic/seeded-random/seeded-random.js';
import { forwardRequest } from '../request-forwarder/request-forwarder.js';

export function createLocalGateway({ healthChecker }) {
  const algorithms = new Map();
  const sessionMetrics = new Map();
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  function algorithmFor(key, seed = 'http-mode', sessionId = 'default') {
    const cacheKey = `${key}:${seed}:${sessionId}`;
    if (!algorithms.has(cacheKey)) algorithms.set(cacheKey, createAlgorithm(key, { random: createSeededRandom(`${key}:${seed}`) }));
    return algorithms.get(cacheKey);
  }

  function metricsFor(sessionId) {
    if (!sessionMetrics.has(sessionId)) sessionMetrics.set(sessionId, new Map());
    return sessionMetrics.get(sessionId);
  }

  function servers(sessionId = 'default') {
    const liveMetrics = metricsFor(sessionId);
    return healthChecker.snapshots().map((server) => {
      const metric = liveMetrics.get(server.id) ?? {};
      return {
        ...server,
        activeConnections: metric.active ?? 0,
        completedCount: metric.completed ?? 0,
        failedAttempts: metric.failed ?? 0,
        averageResponseMs: metric.averageResponseMs ?? 100,
        totalServiceMs: metric.totalResponseMs ?? 0,
      };
    });
  }

  app.get('/health', (request, response) => response.json({ status: 'ready', localOnly: true, servers: servers(String(request.query.sessionId ?? 'default')) }));
  app.get('/servers', (request, response) => response.json({ servers: servers(String(request.query.sessionId ?? 'default')) }));
  app.post('/sessions/close', (request, response) => {
    const sessionId = String(request.body.sessionId ?? '');
    if (!sessionId || sessionId.length > 120) return response.status(400).json({ error: { code: 'INVALID_SESSION', message: 'A valid local session ID is required.' } });
    sessionMetrics.delete(sessionId);
    for (const key of [...algorithms.keys()]) if (key.endsWith(`:${sessionId}`)) algorithms.delete(key);
    return response.status(204).end();
  });
  app.post('/route', async (request, response) => {
    const algorithmKey = request.body.algorithmKey ?? 'round-robin';
    const work = {
      requestId: String(request.body.requestId ?? `http-${Date.now()}`),
      serviceTimeMs: Math.max(1, Math.min(10_000, Number(request.body.serviceTimeMs ?? 100))),
      shouldFail: Boolean(request.body.shouldFail),
    };
    const sessionId = String(request.body.sessionId ?? 'default').slice(0, 120);
    const liveMetrics = metricsFor(sessionId);
    const algorithm = algorithmFor(algorithmKey, request.body.seed, sessionId);
    const attempted = new Set();
    const attemptHistory = [];
    let lastError;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const candidates = servers(sessionId).map((server) => attempted.has(server.id) ? { ...server, health: 'unhealthy' } : server);
      const decision = algorithm.selectServer({ request: { clientKey: request.body.clientKey ?? 'local-client' }, servers: candidates, metrics: Object.fromEntries(candidates.map((server) => [server.id, server])) });
      if (!decision.ok) return response.status(503).json({ error: decision.error, attempts: attempt - 1 });
      const server = candidates.find((candidate) => candidate.id === decision.serverId);
      attempted.add(server.id);
      const metric = liveMetrics.get(server.id) ?? { active: 0, completed: 0, failed: 0, totalResponseMs: 0, averageResponseMs: 0 };
      metric.active += 1;
      liveMetrics.set(server.id, metric);
      const started = Date.now();
      try {
        const result = await forwardRequest(server, work);
        metric.active -= 1;
        metric.completed += 1;
        metric.totalResponseMs += Date.now() - started;
        metric.averageResponseMs = metric.totalResponseMs / metric.completed;
        healthChecker.recordSuccess(server.id);
        algorithm.onRequestComplete?.({ serverId: server.id, responseTimeMs: Date.now() - started });
        attemptHistory.push({ attempt, serverId: server.id, status: 'completed' });
        return response.json({ decision: { ...decision, eligibleServerIds: candidates.filter((candidate) => candidate.enabled !== false && candidate.health === 'healthy').map((candidate) => candidate.id) }, attempt, attemptHistory, result });
      } catch (error) {
        metric.active = Math.max(0, metric.active - 1);
        metric.failed += 1;
        healthChecker.recordFailure(server.id);
        lastError = error;
        attemptHistory.push({ attempt, serverId: server.id, status: 'attempt-failed', errorCode: error.code ?? 'WORKER_REQUEST_FAILED' });
      }
    }
    return response.status(503).json({ error: { code: lastError?.code ?? 'ALL_ATTEMPTS_FAILED', message: lastError?.message ?? 'No worker completed the request.' }, attempts: attempted.size, attemptHistory });
  });

  return app;
}
