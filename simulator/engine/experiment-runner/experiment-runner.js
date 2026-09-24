import { randomUUID } from 'node:crypto';
import { createAlgorithm } from '../../../algo/registry/algorithm-registry.js';
import { createEventBus } from '../../events/event-bus/event-bus.js';
import { EventType } from '../../events/event-types/event-types.js';
import { createMetricsCollector } from '../../metrics/metrics-collector/metrics-collector.js';
import { scheduleMetricSamples } from '../../metrics/metrics-sampler/metrics-sampler.js';
import { calculateSummary } from '../../metrics/summary-calculator/summary-calculator.js';
import { createServerPool } from '../../server/server-pool/server-pool.js';
import { createSeededRandom } from '../../traffic/seeded-random/seeded-random.js';
import { createSimulationClock } from '../simulation-clock/simulation-clock.js';

function decisionContext(pool, request, now) {
  const servers = pool.snapshots();
  return {
    request,
    servers,
    metrics: Object.fromEntries(servers.map((server) => [server.id, server])),
    now,
  };
}

export function runExperiment({ algorithmKey, manifest, runId = randomUUID(), eventSink, metricSampleMs = 1_000 }) {
  const clock = createSimulationClock();
  const pool = createServerPool(manifest.servers);
  const algorithm = createAlgorithm(algorithmKey, { random: createSeededRandom(`${manifest.seed}:${algorithmKey}`) });
  const bus = createEventBus({ runId, sink: eventSink });
  const finalResults = new Map();
  const attemptResults = [];
  const metricSamples = [];
  const collector = createMetricsCollector({ pool, finalResults, generatedRequests: manifest.requests.length });
  let attemptSequence = 0;
  let endTimeMs = 0;

  function scheduleStart(entry, serverId) {
    bus.emit(EventType.REQUEST_STARTED, {
      requestId: entry.request.id,
      attempt: entry.request.attempt,
      serverId,
      queueWaitMs: entry.startTimeMs - entry.queuedAtMs,
      serviceTimeMs: entry.serviceTimeMs,
    }, entry.startTimeMs);
    clock.schedule(entry.finishTimeMs, 'request.complete', { attemptId: entry.request.attemptId, serverId }, 20);
  }

  function routeRequest(baseRequest, now, attempt = 1) {
    const request = {
      ...baseRequest,
      attempt,
      attemptId: `${baseRequest.id}:attempt-${attempt}:${attemptSequence += 1}`,
      originalArrivalTimeMs: baseRequest.originalArrivalTimeMs ?? baseRequest.arrivalTimeMs,
    };
    const context = decisionContext(pool, request, now);
    const decision = algorithm.selectServer(context);
    const eligibleServerIds = context.servers.filter((server) => server.enabled !== false && server.health === 'healthy').map((server) => server.id);
    bus.emit(EventType.ROUTING_DECISION, { requestId: request.id, attempt, eligibleServerIds, ...decision }, now);

    if (!decision.ok) {
      const result = { requestId: request.id, attempt, status: 'failed', errorCode: decision.error.code, finishedAtMs: now };
      attemptResults.push(result);
      finalResults.set(request.id, result);
      bus.emit(EventType.REQUEST_FAILED, result, now);
      return;
    }

    const server = pool.get(decision.serverId);
    const dispatch = server.accept(request, now);
    if (!dispatch.accepted) {
      clock.schedule(now + 1, 'request.retry', { request, reason: 'SERVER_BECAME_UNAVAILABLE' }, 5);
      return;
    }

    if (dispatch.queued) bus.emit(EventType.REQUEST_QUEUED, { requestId: request.id, attempt, serverId: server.id }, now);
    for (const entry of dispatch.started) scheduleStart(entry, server.id);
  }

  for (const request of manifest.requests) {
    clock.schedule(request.arrivalTimeMs, 'request.arrive', { request }, 10);
  }
  for (const serverEvent of manifest.serverEvents) {
    clock.schedule(serverEvent.timeMs, 'server.event', { serverEvent }, 0);
  }
  scheduleMetricSamples(clock, { durationMs: manifest.durationMs, intervalMs: metricSampleMs });

  bus.emit(EventType.RUN_STARTED, { algorithmKey, scenarioKey: manifest.scenarioKey, manifestHash: manifest.hash }, 0);

  while (clock.hasEvents()) {
    const next = clock.next();
    endTimeMs = Math.max(endTimeMs, next.timeMs);

    if (next.type === 'metric.sample') {
      if (finalResults.size === manifest.requests.length && !pool.hasWork()) break;
      const sample = collector.sample(clock.now);
      metricSamples.push(sample);
      bus.emit(EventType.METRICS_SAMPLE, sample, clock.now);
      continue;
    }

    if (next.type === 'request.arrive') {
      bus.emit(EventType.REQUEST_ARRIVED, { requestId: next.payload.request.id, sequence: next.payload.request.sequence }, clock.now);
      routeRequest(next.payload.request, clock.now);
      continue;
    }

    if (next.type === 'request.retry') {
      const { request, reason } = next.payload;
      if (request.attempt >= 2) {
        const result = { requestId: request.id, attempt: request.attempt, status: 'failed', errorCode: reason, finishedAtMs: clock.now };
        attemptResults.push(result);
        finalResults.set(request.id, result);
        bus.emit(EventType.REQUEST_FAILED, result, clock.now);
      } else {
        bus.emit(EventType.REQUEST_RETRIED, { requestId: request.id, previousAttempt: request.attempt, reason }, clock.now);
        routeRequest(request, clock.now, request.attempt + 1);
      }
      continue;
    }

    if (next.type === 'request.complete') {
      const server = pool.get(next.payload.serverId);
      const completion = server.complete(next.payload.attemptId, clock.now);
      if (completion.ignored) continue;
      const { request, startTimeMs, queuedAtMs, serviceTimeMs } = completion.entry;
      const result = {
        requestId: request.id,
        sequence: request.sequence,
        clientKey: request.clientKey,
        attempt: request.attempt,
        status: 'completed',
        serverId: server.id,
        arrivedAtMs: request.originalArrivalTimeMs,
        queuedAtMs,
        startedAtMs: startTimeMs,
        finishedAtMs: clock.now,
        queueWaitMs: startTimeMs - queuedAtMs,
        serviceTimeMs,
        responseTimeMs: clock.now - request.originalArrivalTimeMs,
      };
      attemptResults.push(result);
      finalResults.set(request.id, result);
      algorithm.onRequestComplete?.({ serverId: server.id, responseTimeMs: result.responseTimeMs });
      bus.emit(EventType.REQUEST_COMPLETED, result, clock.now);
      for (const entry of completion.started) scheduleStart(entry, server.id);
      continue;
    }

    if (next.type === 'server.event') {
      const event = next.payload.serverEvent;
      const server = pool.get(event.serverId);
      if (!server) continue;
      if (event.type === 'fail') {
        const affected = server.fail();
        bus.emit(EventType.SERVER_HEALTH_CHANGED, { serverId: server.id, health: 'unhealthy', affectedRequests: affected.length }, clock.now);
        for (const entry of affected) {
          attemptResults.push({ requestId: entry.request.id, attempt: entry.request.attempt, serverId: server.id, status: 'attempt-failed', errorCode: 'SERVER_FAILED', finishedAtMs: clock.now });
          bus.emit(EventType.REQUEST_FAILED, { requestId: entry.request.id, attempt: entry.request.attempt, serverId: server.id, errorCode: 'SERVER_FAILED', willRetry: entry.request.attempt < 2 }, clock.now);
          clock.schedule(clock.now + 1, 'request.retry', { request: entry.request, reason: 'SERVER_FAILED' }, 5);
        }
      } else if (event.type === 'recover') {
        server.recover(clock.now);
        bus.emit(EventType.SERVER_HEALTH_CHANGED, { serverId: server.id, health: 'healthy' }, clock.now);
      } else {
        server.setLatencyMultiplier(event.multiplier);
        bus.emit(EventType.SERVER_HEALTH_CHANGED, { serverId: server.id, health: server.health, latencyMultiplier: event.multiplier }, clock.now);
      }
    }
  }

  const finalSample = collector.sample(endTimeMs);
  metricSamples.push(finalSample);
  bus.emit(EventType.METRICS_SAMPLE, finalSample, endTimeMs);
  const summary = calculateSummary({ manifest, finalResults, attemptResults, serverSnapshots: pool.snapshots(), endTimeMs });
  bus.emit(EventType.RUN_COMPLETED, { summary }, endTimeMs);

  return {
    id: runId,
    algorithmKey,
    scenarioKey: manifest.scenarioKey,
    manifestHash: manifest.hash,
    status: 'completed',
    summary,
    finalResults: [...finalResults.values()].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0)),
    attemptResults,
    metricSamples,
    events: bus.all(),
  };
}
