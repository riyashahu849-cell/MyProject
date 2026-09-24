import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildUnequalCapacityScenario({ random, durationMs = 8_000, requestRate = 10 }) {
  return {
    requests: generateFixedRateRequests({ random, durationMs, requestRate, serviceTime: ({ random: rng }) => rng.integer(260, 420) }),
    serverEvents: [],
    serverOverrides: [
      { id: 'server-1', capacity: 1, weight: 1 },
      { id: 'server-2', capacity: 2, weight: 2 },
      { id: 'server-3', capacity: 3, weight: 3 },
    ],
  };
}

