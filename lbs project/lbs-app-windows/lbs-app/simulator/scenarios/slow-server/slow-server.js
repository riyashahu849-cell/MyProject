import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildSlowServerScenario({ random, durationMs = 10_000, requestRate = 8 }) {
  return {
    requests: generateFixedRateRequests({ random, durationMs, requestRate, serviceTime: ({ random: rng }) => rng.integer(180, 300) }),
    serverEvents: [
      { timeMs: Math.round(durationMs * 0.3), type: 'slow', serverId: 'server-2', multiplier: 4 },
      { timeMs: Math.round(durationMs * 0.75), type: 'normal', serverId: 'server-2', multiplier: 1 },
    ],
  };
}

