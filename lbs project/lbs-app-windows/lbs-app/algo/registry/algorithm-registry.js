import { assertAlgorithm } from '../contract/algorithm-contract.js';
import { createIpHash } from '../ip-hash/ip-hash.js';
import { createLeastConnections } from '../least-connections/least-connections.js';
import { createLeastResponseTime } from '../least-response-time/least-response-time.js';
import { createRandom } from '../random/random.js';
import { createRoundRobin } from '../round-robin/round-robin.js';
import { createWeightedRoundRobin } from '../weighted-round-robin/weighted-round-robin.js';

export const algorithmMetadata = Object.freeze([
  { key: 'round-robin', name: 'Round Robin', rule: 'Take turns in a fixed cycle.', strengths: 'Simple and even request counts.', weakness: 'Ignores request size and server capacity.', idealScenario: 'steady', example: 'A → B → C → A' },
  { key: 'weighted-round-robin', name: 'Weighted Round Robin', rule: 'Take turns in proportion to server weight.', strengths: 'Uses known capacity differences.', weakness: 'Does not react to live queues.', idealScenario: 'unequal-capacity', example: 'Weights 1:2:3 produce 1, 2, and 3 choices per cycle' },
  { key: 'least-connections', name: 'Least Connections', rule: 'Choose the fewest active requests.', strengths: 'Adapts to long or variable work.', weakness: 'Connection count is only a proxy for load.', idealScenario: 'variable-duration', example: 'Active counts 3, 1, 2 choose server B' },
  { key: 'least-response-time', name: 'Least Response Time', rule: 'Choose the lowest latency plus load score.', strengths: 'Adapts to a slowing server.', weakness: 'Needs feedback and sensible cold-start values.', idealScenario: 'slow-server', example: 'Scores 240, 95, 130 ms choose server B' },
  { key: 'ip-hash', name: 'IP Hash', rule: 'Hash a stable client key to a server.', strengths: 'Provides simple session affinity.', weakness: 'Can be uneven and remaps when membership changes.', idealScenario: 'sticky-clients', example: 'client-7 hashes to server C on every request' },
  { key: 'random', name: 'Random', rule: 'Use a seeded random draw.', strengths: 'Small and useful as a baseline.', weakness: 'Noisy for small samples.', idealScenario: 'steady', example: 'The same seed repeats B, A, B, C' },
]);

const factories = new Map([
  ['round-robin', createRoundRobin],
  ['weighted-round-robin', createWeightedRoundRobin],
  ['least-connections', createLeastConnections],
  ['least-response-time', createLeastResponseTime],
  ['ip-hash', createIpHash],
  ['random', createRandom],
]);

export function createAlgorithm(key, options = {}) {
  const factory = factories.get(key);
  if (!factory) throw new Error(`Unknown algorithm: ${key}`);
  return assertAlgorithm(factory(options));
}

export function listAlgorithms() {
  return algorithmMetadata.map((item) => ({ ...item }));
}
