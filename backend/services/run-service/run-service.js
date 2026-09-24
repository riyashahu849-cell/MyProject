import { randomUUID } from 'node:crypto';
import { runExperiment } from '../../../simulator/engine/experiment-runner/experiment-runner.js';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';
import { runHttpExperiment } from '../../../simulator/engine/http-experiment-runner/http-experiment-runner.js';
import { createMetricRepository } from '../../db/repositories/metric-repository/metric-repository.js';
import { createRequestRepository } from '../../db/repositories/request-repository/request-repository.js';
import { createRunRepository } from '../../db/repositories/run-repository/run-repository.js';
import { createServerEventRepository } from '../../db/repositories/server-event-repository/server-event-repository.js';
import { createEventThrottle } from '../../realtime/event-throttle/event-throttle.js';

const appVersion = '0.1.0';

function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

function apiRun(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    algorithmKey: row.algorithm_key,
    scenarioKey: row.scenario_key,
    runtimeMode: row.runtime_mode,
    seed: row.seed,
    status: row.status,
    manifestHash: row.manifest_hash,
    config: row.config_json,
    summary: row.summary_json,
    servers: row.servers ?? [],
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    comparisonId: row.comparison_id,
    appVersion: row.app_version,
  };
}

export function createRunService({
  pool,
  eventPublisher,
  runtimeControl = null,
  gatewayUrl = 'http://127.0.0.1:4000',
  eventBatchMs = 100,
  metricSampleMs = 1_000,
}) {
  const runRepository = createRunRepository(pool);
  const requestRepository = createRequestRepository(pool);
  const metricRepository = createMetricRepository(pool);
  const serverEventRepository = createServerEventRepository(pool);
  const activeRuns = new Map();

  function scheduleCleanup(id) {
    setTimeout(() => activeRuns.delete(id), 60_000).unref?.();
  }

  async function publishRuntimeHealth(state, serverId, health, source = 'health-probe') {
    if (state.runtimeHealth.get(serverId) === health) return false;
    state.runtimeHealth.set(serverId, health);
    const event = {
      schemaVersion: '1.0',
      runId: state.id,
      sequence: state.externalSequence += 1,
      type: 'server.health_changed',
      simulationTimeMs: Math.max(0, Date.now() - state.startedAt),
      occurredAt: new Date().toISOString(),
      payload: { serverId, health, source },
    };
    state.lastEvent = event;
    eventPublisher.publishRunEvent(event);
    await serverEventRepository.insertBatch(state.id, [event]);
    return true;
  }

  async function createStoredRun(config, manifest, { id = randomUUID(), comparisonId = null } = {}) {
    const storedConfig = {
      ...config,
      environment: { node: process.version, platform: process.platform, architecture: process.arch },
    };
    const record = {
      id,
      name: config.name || `${config.algorithmKey} - ${config.scenarioKey}`,
      algorithmKey: config.algorithmKey,
      scenarioKey: config.scenarioKey,
      runtimeMode: config.runtimeMode ?? 'virtual',
      seed: String(config.seed),
      status: 'running',
      manifestHash: manifest.hash,
      config: storedConfig,
      appVersion,
      comparisonId,
    };
    await runRepository.create(record, manifest.servers);
    return record;
  }

  async function persistResult(record, result, { finalize = true } = {}) {
    for (const batch of chunks(result.attemptResults, 250)) await requestRepository.insertBatch(record.id, batch);
    for (const batch of chunks(result.metricSamples, 100)) await metricRepository.insertSamples(record.id, batch);
    const serverEvents = result.events.filter((event) => event.type === 'server.health_changed' && event.payload.serverId);
    for (const batch of chunks(serverEvents, 100)) await serverEventRepository.insertBatch(record.id, batch);
    if (finalize) await runRepository.finalize(record.id, result.status, result.summary);
  }

  function replay(record, result, playbackSpeed = 4) {
    const state = activeRuns.get(record.id);
    const events = result.events;
    state.result = result;
    state.replayStartedAt = Date.now();
    state.status = 'running';
    const lastSimulationTime = events.at(-1)?.simulationTimeMs ?? 0;
    const throttle = createEventThrottle({ publish: (event) => eventPublisher.publishRunEvent(event), batchMs: eventBatchMs });
    state.throttle = throttle;

    for (const event of events) {
      const delay = Math.max(0, Math.round(event.simulationTimeMs / playbackSpeed));
      const timer = setTimeout(() => {
        if (state.status !== 'running') return;
        state.lastEvent = event;
        throttle.push(event);
      }, delay);
      state.timers.push(timer);
    }

    state.timers.push(setTimeout(async () => {
      if (state.status !== 'running') return;
      state.status = 'completed';
      throttle.close();
      await runRepository.finalize(record.id, 'completed', result.summary);
      scheduleCleanup(record.id);
    }, Math.round(lastSimulationTime / playbackSpeed) + 25));
  }

  async function execute(record, manifest, { replayEvents = true, playbackSpeed = 4 } = {}) {
    if (record.runtimeMode === 'http') {
      const state = activeRuns.get(record.id);
      const controller = new AbortController();
      const throttle = createEventThrottle({ publish: (event) => eventPublisher.publishRunEvent(event), batchMs: eventBatchMs });
      if (state) {
        state.status = 'running';
        state.abortController = controller;
        state.throttle = throttle;
      }
      const result = await runHttpExperiment({
        algorithmKey: record.algorithmKey,
        manifest,
        runId: record.id,
        playbackSpeed,
        gatewayUrl,
        runtimeControl,
        eventSink: (event) => throttle.push(event),
        metricSampleMs,
        signal: controller.signal,
      });
      throttle.close();
      await persistResult(record, result, { finalize: result.status === 'completed' });
      if (result.status === 'stopped') await runRepository.finalize(record.id, 'stopped', result.summary);
      if (state) {
        state.result = result;
        state.lastEvent = result.events.at(-1);
        if (state.status !== 'stopped') state.status = result.status;
        scheduleCleanup(record.id);
      }
      return result;
    }
    const result = runExperiment({ algorithmKey: record.algorithmKey, manifest, runId: record.id, metricSampleMs });
    await persistResult(record, result, { finalize: !replayEvents });
    if (replayEvents) replay(record, result, playbackSpeed);
    return result;
  }

  return {
    async start(config) {
      const httpServers = config.runtimeMode === 'http' && runtimeControl?.status
        ? runtimeControl.status().map((server) => ({ id: server.id, name: server.name, host: server.host, port: server.port, weight: Number(server.weight), capacity: Number(server.capacity), enabled: true, health: server.health ?? 'healthy' }))
        : undefined;
      const manifest = createWorkloadManifest({ ...config, ...(httpServers ? { servers: httpServers } : {}) });
      const record = await createStoredRun(config, manifest);
      activeRuns.set(record.id, { id: record.id, record, manifest, status: 'pending', timers: [], lastEvent: null, result: null, startedAt: Date.now(), externalSequence: 1_000_000, runtimeHealth: new Map(manifest.servers.map((server) => [server.id, server.health ?? 'healthy'])) });
      setTimeout(async () => {
        const state = activeRuns.get(record.id);
        if (!state || state.status === 'stopped') return;
        try {
          await execute(record, manifest, { replayEvents: true, playbackSpeed: config.playbackSpeed ?? 4 });
        } catch (error) {
          if (state.status === 'stopped') return;
          state.status = 'failed';
          state.error = error.message;
          await runRepository.finalize(record.id, 'failed', { error: error.message });
          eventPublisher.publishRunEvent({ schemaVersion: '1.0', runId: record.id, sequence: 0, type: 'run.failed', simulationTimeMs: 0, occurredAt: new Date().toISOString(), payload: { message: error.message } });
          scheduleCleanup(record.id);
        }
      }, 250);
      return { id: record.id, status: 'pending', manifestHash: manifest.hash };
    },
    async executeNow(config, { comparisonId, manifest = createWorkloadManifest(config) } = {}) {
      const record = await createStoredRun(config, manifest, { comparisonId });
      const result = await execute(record, manifest, { replayEvents: false });
      return { record, result };
    },
    async stop(id) {
      const state = activeRuns.get(id);
      if (!state || !['pending', 'running'].includes(state.status)) return false;
      state.status = 'stopped';
      state.abortController?.abort();
      for (const timer of state.timers) clearTimeout(timer);
      state.throttle?.close();
      await runRepository.finalize(id, 'stopped', state.result?.summary ?? null);
      eventPublisher.publishRunEvent({ schemaVersion: '1.0', runId: id, sequence: 0, type: 'run.stopped', simulationTimeMs: state.lastEvent?.simulationTimeMs ?? 0, occurredAt: new Date().toISOString(), payload: {} });
      scheduleCleanup(id);
      return true;
    },
    async get(id) {
      const stored = apiRun(await runRepository.get(id));
      const active = activeRuns.get(id);
      return stored ? { ...stored, status: active?.status ?? stored.status, lastEvent: active?.lastEvent ?? null } : null;
    },
    async list(options) {
      return (await runRepository.list(options)).map(apiRun);
    },
    async delete(id) {
      if (activeRuns.has(id) && ['pending', 'running'].includes(activeRuns.get(id).status)) return false;
      return runRepository.delete(id);
    },
    async failServer(id, serverId) {
      const state = activeRuns.get(id);
      if (!state || !['pending', 'running'].includes(state.status) || state.record.runtimeMode !== 'http' || !runtimeControl) return false;
      if (!state.manifest.servers.some((server) => server.id === serverId)) return false;
      const failed = await runtimeControl.fail(serverId);
      if (!failed) return false;
      await publishRuntimeHealth(state, serverId, 'unhealthy', 'manual-http-control');
      return true;
    },
    async recoverServer(id, serverId) {
      const state = activeRuns.get(id);
      if (!state || !['pending', 'running'].includes(state.status) || state.record.runtimeMode !== 'http' || !runtimeControl) return false;
      if (!state.manifest.servers.some((server) => server.id === serverId)) return false;
      await runtimeControl.recover(serverId);
      await publishRuntimeHealth(state, serverId, 'healthy', 'manual-http-control');
      return true;
    },
    async recordRuntimeHealthChange({ serverId, health, source = 'health-probe' }) {
      const matching = [...activeRuns.values()].filter((state) => ['pending', 'running'].includes(state.status)
        && state.record.runtimeMode === 'http'
        && state.manifest.servers.some((server) => server.id === serverId));
      for (const state of matching) await publishRuntimeHealth(state, serverId, health, source);
      return matching.length;
    },
    async snapshot(id) {
      return this.get(id);
    },
    async markInterrupted() {
      return runRepository.markInterrupted();
    },
  };
}
