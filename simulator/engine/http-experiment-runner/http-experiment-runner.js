import { randomUUID } from 'node:crypto';
import { createEventBus } from '../../events/event-bus/event-bus.js';
import { EventType } from '../../events/event-types/event-types.js';
import { calculateSummary } from '../../metrics/summary-calculator/summary-calculator.js';

function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      resolve(false);
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function apiServerToSnapshot(server) {
  return {
    ...server,
    activeConnections: server.activeConnections ?? 0,
    queueDepth: 0,
    completedCount: server.completedCount ?? 0,
    failedAttempts: server.failedAttempts ?? 0,
    averageResponseMs: (server.completedCount ?? 0) > 0 ? (server.averageResponseMs ?? 0) : 0,
    simulatedCpuPct: Math.min(100, ((server.activeConnections ?? 0) / Math.max(1, server.capacity ?? 1)) * 100),
    simulatedMemoryPct: Math.min(100, ((server.activeConnections ?? 0) / Math.max(1, server.capacity ?? 1)) * 80),
    totalServiceMs: server.totalServiceMs ?? 0,
  };
}

export async function runHttpExperiment({
  algorithmKey,
  manifest,
  gatewayUrl = 'http://127.0.0.1:4000',
  runtimeControl,
  playbackSpeed = 4,
  runId = randomUUID(),
  eventSink,
  metricSampleMs = 1_000,
  signal,
}) {
  const bus = createEventBus({ runId, sink: eventSink });
  const startedAt = Date.now();
  const finalResults = new Map();
  const attemptResults = [];
  const metricSamples = [];
  let finished = false;

  function simulationNow() {
    return Math.round((Date.now() - startedAt) * playbackSpeed);
  }

  const sessionQuery = `?sessionId=${encodeURIComponent(runId)}`;

  bus.emit(EventType.RUN_STARTED, { algorithmKey, scenarioKey: manifest.scenarioKey, manifestHash: manifest.hash, runtimeMode: 'http' }, 0);

  const metricTimer = setInterval(async () => {
    try {
      const response = await fetch(`${gatewayUrl}/servers${sessionQuery}`);
      const body = await response.json();
      const servers = body.servers.map(apiServerToSnapshot);
      const sample = {
        simulationTimeMs: simulationNow(),
        servers,
        system: {
          generatedRequests: manifest.requests.length,
          finalizedRequests: finalResults.size,
          completedRequests: [...finalResults.values()].filter((result) => result.status === 'completed').length,
          failedRequests: [...finalResults.values()].filter((result) => result.status === 'failed').length,
          activeConnections: servers.reduce((sum, server) => sum + server.activeConnections, 0),
          queueDepth: 0,
        },
      };
      metricSamples.push(sample);
      bus.emit(EventType.METRICS_SAMPLE, sample, sample.simulationTimeMs);
    } catch {
      // A failed sample must not fail client work; gateway health is reflected by request events.
    }
  }, Math.max(100, metricSampleMs / playbackSpeed));

  const lifecycleTasks = manifest.serverEvents.filter((event) => ['fail', 'recover'].includes(event.type)).map(async (event) => {
    if (!await delay(event.timeMs / playbackSpeed, signal)) return;
    if (finished || signal?.aborted || !runtimeControl) return;
    if (event.type === 'fail') await runtimeControl.fail(event.serverId);
    else await runtimeControl.recover(event.serverId);
    if (!runtimeControl.managesHealthEvents) bus.emit(EventType.SERVER_HEALTH_CHANGED, { serverId: event.serverId, health: event.type === 'fail' ? 'unhealthy' : 'healthy', source: 'http-process' }, simulationNow());
  });

  const requestTasks = manifest.requests.map(async (request) => {
    if (!await delay(request.arrivalTimeMs / playbackSpeed, signal)) return;
    if (finished || signal?.aborted) return;
    const arrivedAtMs = Date.now() - startedAt;
    bus.emit(EventType.REQUEST_ARRIVED, { requestId: request.id, sequence: request.sequence, runtimeMode: 'http' }, simulationNow());
    try {
      const response = await fetch(`${gatewayUrl}/route`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal,
        body: JSON.stringify({
          algorithmKey,
          seed: manifest.seed,
          sessionId: runId,
          requestId: request.id,
          clientKey: request.clientKey,
          serviceTimeMs: Math.max(1, Math.round(request.serviceTimeMs / playbackSpeed)),
        }),
      });
      const body = await response.json();
      const finishedAtMs = Date.now() - startedAt;
      if (!response.ok) throw Object.assign(new Error(body.error?.message ?? body.error?.code ?? 'Gateway request failed'), { code: body.error?.code, attempts: body.attempts, attemptHistory: body.attemptHistory });
      for (const prior of (body.attemptHistory ?? []).filter((attempt) => attempt.status === 'attempt-failed')) {
        attemptResults.push({
          requestId: request.id,
          sequence: request.sequence,
          clientKey: request.clientKey,
          attempt: prior.attempt,
          status: 'attempt-failed',
          serverId: prior.serverId,
          errorCode: prior.errorCode,
          arrivedAtMs,
          finishedAtMs,
        });
        bus.emit(EventType.REQUEST_RETRIED, { requestId: request.id, previousAttempt: prior.attempt, serverId: prior.serverId, reason: prior.errorCode }, simulationNow());
      }
      const result = {
        requestId: request.id,
        sequence: request.sequence,
        clientKey: request.clientKey,
        attempt: body.attempt,
        status: 'completed',
        serverId: body.result.workerId,
        arrivedAtMs,
        queuedAtMs: arrivedAtMs,
        startedAtMs: arrivedAtMs,
        finishedAtMs,
        queueWaitMs: 0,
        serviceTimeMs: body.result.gatewayElapsedMs,
        responseTimeMs: finishedAtMs - arrivedAtMs,
      };
      bus.emit(EventType.ROUTING_DECISION, { requestId: request.id, attempt: body.attempt, ...body.decision }, Math.round(arrivedAtMs * playbackSpeed));
      attemptResults.push(result);
      finalResults.set(request.id, result);
      bus.emit(EventType.REQUEST_COMPLETED, result, simulationNow());
    } catch (error) {
      if (signal?.aborted) return;
      const history = error.attemptHistory ?? [];
      for (const prior of history.slice(0, -1)) {
        attemptResults.push({ requestId: request.id, sequence: request.sequence, clientKey: request.clientKey, attempt: prior.attempt, status: 'attempt-failed', serverId: prior.serverId, errorCode: prior.errorCode, arrivedAtMs, finishedAtMs: Date.now() - startedAt });
        bus.emit(EventType.REQUEST_RETRIED, { requestId: request.id, previousAttempt: prior.attempt, serverId: prior.serverId, reason: prior.errorCode }, simulationNow());
      }
      const finalAttempt = history.at(-1);
      const result = { requestId: request.id, sequence: request.sequence, clientKey: request.clientKey, attempt: error.attempts ?? 1, status: 'failed', serverId: finalAttempt?.serverId, errorCode: error.code ?? 'HTTP_REQUEST_FAILED', arrivedAtMs, finishedAtMs: Date.now() - startedAt };
      attemptResults.push(result);
      finalResults.set(request.id, result);
      bus.emit(EventType.REQUEST_FAILED, result, simulationNow());
    }
  });

  await Promise.all([...requestTasks, ...lifecycleTasks]);
  finished = true;
  clearInterval(metricTimer);
  let serverSnapshots = manifest.servers.map(apiServerToSnapshot);
  try {
    const serverResponse = await fetch(`${gatewayUrl}/servers${sessionQuery}`);
    serverSnapshots = (await serverResponse.json()).servers.map(apiServerToSnapshot);
  } catch {
    // A stop can abort the final snapshot; the manifest still provides a valid summary shape.
  }
  const endTimeMs = Date.now() - startedAt;
  const summary = calculateSummary({ manifest, finalResults, attemptResults, serverSnapshots, endTimeMs });
  summary.metricSource = 'measured-http-timing';
  const status = signal?.aborted ? 'stopped' : 'completed';
  if (status === 'completed') bus.emit(EventType.RUN_COMPLETED, { summary, runtimeMode: 'http' }, simulationNow());
  try {
    await fetch(`${gatewayUrl}/sessions/close`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: runId }) });
  } catch {
    // Session cleanup is best effort during shutdown; no remote resource is involved.
  }
  return {
    id: runId,
    algorithmKey,
    scenarioKey: manifest.scenarioKey,
    manifestHash: manifest.hash,
    status,
    summary,
    finalResults: [...finalResults.values()].sort((a, b) => a.sequence - b.sequence),
    attemptResults,
    metricSamples,
    events: bus.all(),
  };
}
