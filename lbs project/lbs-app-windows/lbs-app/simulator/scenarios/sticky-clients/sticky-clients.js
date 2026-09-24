import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildStickyClientsScenario({ random, durationMs = 8_000, requestRate = 8 }) {
  return {
    requests: generateFixedRateRequests({
      random,
      durationMs,
      requestRate,
      clientKeys: ['class-a', 'class-b', 'class-c', 'class-d'],
      serviceTime: ({ random: rng }) => rng.integer(140, 260),
    }),
    serverEvents: [],
  };
}
