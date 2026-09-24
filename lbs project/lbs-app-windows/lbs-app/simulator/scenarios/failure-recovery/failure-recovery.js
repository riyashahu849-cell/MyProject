import { generateFixedRateRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildFailureRecoveryScenario({ random, durationMs = 10_000, requestRate = 8 }) {
  return {
    requests: generateFixedRateRequests({ random, durationMs, requestRate, serviceTime: ({ random: rng }) => rng.integer(220, 420) }),
    serverEvents: [
      { timeMs: Math.round(durationMs * 0.3), type: 'fail', serverId: 'server-2' },
      { timeMs: Math.round(durationMs * 0.7), type: 'recover', serverId: 'server-2' },
    ],
  };
}

