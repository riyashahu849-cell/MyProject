import { HealthState } from '../health-state/health-state.js';
import { createRequestQueue } from '../request-queue/request-queue.js';

export function createVirtualServer(config) {
  const state = {
    id: config.id,
    name: config.name ?? config.id,
    capacity: Number(config.capacity ?? 1),
    weight: Number(config.weight ?? config.capacity ?? 1),
    enabled: config.enabled !== false,
    health: config.health ?? HealthState.HEALTHY,
    latencyMultiplier: Number(config.latencyMultiplier ?? 1),
    maxQueueDepth: config.maxQueueDepth === undefined ? Number.POSITIVE_INFINITY : Number(config.maxQueueDepth),
    active: new Map(),
    queue: createRequestQueue(),
    completedCount: 0,
    failedAttempts: 0,
    totalServiceMs: 0,
    totalResponseMs: 0,
  };

  if (!Number.isInteger(state.capacity) || state.capacity < 1) throw new Error(`${state.id} capacity must be a positive integer`);
  if (!(state.maxQueueDepth === Number.POSITIVE_INFINITY || (Number.isInteger(state.maxQueueDepth) && state.maxQueueDepth >= 0))) throw new Error(`${state.id} maxQueueDepth must be a non-negative integer`);

  function startRequest(entry, now) {
    const serviceTimeMs = Math.max(1, Math.round(entry.request.serviceTimeMs * state.latencyMultiplier));
    const activeEntry = { ...entry, startTimeMs: now, serviceTimeMs, finishTimeMs: now + serviceTimeMs };
    state.active.set(entry.request.attemptId, activeEntry);
    return activeEntry;
  }

  function startQueued(now) {
    const started = [];
    while (state.health === HealthState.HEALTHY && state.active.size < state.capacity && state.queue.length) {
      started.push(startRequest(state.queue.shift(), now));
    }
    return started;
  }

  return {
    get id() { return state.id; },
    get health() { return state.health; },
    accept(request, now) {
      const entry = { request, queuedAtMs: now };
      if (state.health !== HealthState.HEALTHY || !state.enabled) return { accepted: false, started: [], queued: false };
      if (state.active.size < state.capacity) return { accepted: true, started: [startRequest(entry, now)], queued: false };
      if (state.queue.length >= state.maxQueueDepth) return { accepted: false, started: [], queued: false, reason: 'QUEUE_FULL' };
      state.queue.push(entry);
      return { accepted: true, started: [], queued: true };
    },
    complete(attemptId, now) {
      const entry = state.active.get(attemptId);
      if (!entry) return { ignored: true, started: [] };
      state.active.delete(attemptId);
      state.completedCount += 1;
      state.totalServiceMs += entry.serviceTimeMs;
      state.totalResponseMs += now - entry.request.originalArrivalTimeMs;
      return { ignored: false, entry, started: startQueued(now) };
    },
    fail() {
      if (state.health === HealthState.UNHEALTHY) return [];
      state.health = HealthState.UNHEALTHY;
      const affected = [...state.active.values(), ...state.queue.drain()];
      state.failedAttempts += affected.length;
      state.active.clear();
      return affected;
    },
    recover(now) {
      state.health = HealthState.HEALTHY;
      return startQueued(now);
    },
    setLatencyMultiplier(multiplier) {
      state.latencyMultiplier = Math.max(0.1, Number(multiplier));
    },
    snapshot() {
      const activeConnections = state.active.size + state.queue.length;
      return {
        id: state.id,
        name: state.name,
        capacity: state.capacity,
        weight: state.weight,
        enabled: state.enabled,
        health: state.health,
        latencyMultiplier: state.latencyMultiplier,
        maxQueueDepth: Number.isFinite(state.maxQueueDepth) ? state.maxQueueDepth : null,
        activeConnections,
        runningCount: state.active.size,
        queueDepth: state.queue.length,
        completedCount: state.completedCount,
        failedAttempts: state.failedAttempts,
        averageResponseMs: state.completedCount ? state.totalResponseMs / state.completedCount : 0,
        simulatedCpuPct: Math.min(100, (state.active.size / state.capacity) * 100),
        simulatedMemoryPct: Math.min(100, ((state.active.size + state.queue.length * 0.35) / state.capacity) * 100),
        totalServiceMs: state.totalServiceMs,
      };
    },
  };
}
