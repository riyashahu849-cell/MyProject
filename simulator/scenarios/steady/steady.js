import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildSteadyScenario({ random, durationMs = 8_000, requestRate = 6 }) {
  return {
    requests: generateFixedRateRequests({
      random,
      durationMs,
      requestRate,
      serviceTime: ({ random: rng }) => rng.integer(180, 260),
    }),
    serverEvents: [],
  };
}

