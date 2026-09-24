import { buildBurstScenario } from './burst/burst.js';
import { buildFailureRecoveryScenario } from './failure-recovery/failure-recovery.js';
import { buildSlowServerScenario } from './slow-server/slow-server.js';
import { buildSteadyScenario } from './steady/steady.js';
import { buildStickyClientsScenario } from './sticky-clients/sticky-clients.js';
import { buildUnequalCapacityScenario } from './unequal-capacity/unequal-capacity.js';
import { buildVariableDurationScenario } from './variable-duration/variable-duration.js';

export const scenarioMetadata = Object.freeze([
  { key: 'steady', name: 'Steady traffic', description: 'Equal servers receive similar work at a fixed rate.', lesson: 'Round Robin is a strong simple fit.', defaults: { requestRate: 6, durationMs: 8000 } },
  { key: 'burst', name: 'Burst traffic', description: 'A calm stream becomes a sharp request spike.', lesson: 'Queues reveal how adaptive choices recover.', defaults: { requestRate: 8, durationMs: 8000 } },
  { key: 'unequal-capacity', name: 'Unequal capacity', description: 'Servers can process one, two, or three concurrent jobs.', lesson: 'Static weights help when capacity is known.', defaults: { requestRate: 8, durationMs: 8000 } },
  { key: 'variable-duration', name: 'Variable request duration', description: 'Short and long work arrive in a repeatable mix.', lesson: 'Request count is not the same as work.', defaults: { requestRate: 8, durationMs: 8000 } },
  { key: 'slow-server', name: 'Slowing server', description: 'One server temporarily becomes four times slower.', lesson: 'Feedback-based routing can adapt.', defaults: { requestRate: 8, durationMs: 8000 } },
  { key: 'failure-recovery', name: 'Failure and recovery', description: 'One server fails and later returns.', lesson: 'Healthy-server filtering protects availability.', defaults: { requestRate: 6, durationMs: 8000 } },
  { key: 'sticky-clients', name: 'Sticky clients', description: 'Four clients send repeated requests across three servers.', lesson: 'IP Hash trades balance for affinity.', defaults: { requestRate: 8, durationMs: 8000 } },
]);

const builders = new Map([
  ['steady', buildSteadyScenario],
  ['burst', buildBurstScenario],
  ['unequal-capacity', buildUnequalCapacityScenario],
  ['variable-duration', buildVariableDurationScenario],
  ['slow-server', buildSlowServerScenario],
  ['failure-recovery', buildFailureRecoveryScenario],
  ['sticky-clients', buildStickyClientsScenario],
]);

export function buildScenario(key, options) {
  const builder = builders.get(key);
  if (!builder) throw new Error(`Unknown scenario: ${key}`);
  return builder(options);
}

export function listScenarios() {
  return scenarioMetadata.map((item) => ({ ...item }));
}
