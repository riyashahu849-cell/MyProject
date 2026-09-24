import { createHash } from 'node:crypto';
import { buildScenario } from '../../scenarios/scenario-registry.js';
import { createSeededRandom } from '../seeded-random/seeded-random.js';

const defaultServers = [
  { id: 'server-1', name: 'Atlas', capacity: 2, weight: 1, enabled: true, health: 'healthy' },
  { id: 'server-2', name: 'Beacon', capacity: 2, weight: 2, enabled: true, health: 'healthy' },
  { id: 'server-3', name: 'Comet', capacity: 2, weight: 3, enabled: true, health: 'healthy' },
];

function applyOverrides(servers, overrides = []) {
  const byId = new Map(overrides.map((server) => [server.id, server]));
  return servers.map((server) => ({ ...server, ...(byId.get(server.id) ?? {}) }));
}

export function hashManifest(manifest) {
  const source = JSON.stringify({
    scenarioKey: manifest.scenarioKey,
    seed: manifest.seed,
    warmupMs: manifest.warmupMs,
    servers: manifest.servers,
    requests: manifest.requests,
    serverEvents: manifest.serverEvents,
  });
  return createHash('sha256').update(source).digest('hex');
}

export function createWorkloadManifest({
  scenarioKey = 'steady',
  seed = 'class-demo',
  durationMs = 8_000,
  requestRate = 6,
  servers = defaultServers,
  warmupMs = Math.min(1_000, Math.round(durationMs * 0.1)),
} = {}) {
  const random = createSeededRandom(seed);
  const scenario = buildScenario(scenarioKey, { random, durationMs, requestRate });
  const manifest = {
    schemaVersion: '1.0',
    scenarioKey,
    seed: String(seed),
    durationMs,
    requestRate,
    warmupMs,
    servers: applyOverrides(servers.map((server) => ({ ...server })), scenario.serverOverrides),
    requests: scenario.requests.map((request) => ({ ...request })),
    serverEvents: scenario.serverEvents.map((event) => ({ ...event })),
  };
  return Object.freeze({ ...manifest, hash: hashManifest(manifest) });
}

export function serializeWorkloadManifest(manifest) {
  return JSON.stringify(manifest);
}

export function loadWorkloadManifest(serialized) {
  const parsed = typeof serialized === 'string' ? JSON.parse(serialized) : structuredClone(serialized);
  if (!parsed || parsed.schemaVersion !== '1.0' || typeof parsed.scenarioKey !== 'string' || !Array.isArray(parsed.servers) || !Array.isArray(parsed.requests) || !Array.isArray(parsed.serverEvents)) {
    throw new TypeError('Invalid workload manifest structure.');
  }
  const calculatedHash = hashManifest(parsed);
  if (parsed.hash && parsed.hash !== calculatedHash) throw new Error('Workload manifest hash does not match its contents.');
  return Object.freeze({ ...parsed, hash: calculatedHash });
}

export { defaultServers };
