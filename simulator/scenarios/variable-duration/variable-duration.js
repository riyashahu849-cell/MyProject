import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildVariableDurationScenario({ random, durationMs = 8_000, requestRate = 8 }) {
  const durations = [90, 140, 240, 700, 1_200, 1_800];
  return {
    requests: generateFixedRateRequests({
      random,
      durationMs,
      requestRate,
      serviceTime: ({ random: rng }) => durations[rng.integer(0, durations.length - 1)],
    }),
    serverEvents: [],
  };
}

