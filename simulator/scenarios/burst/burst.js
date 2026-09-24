import { generatePhasedRequests } from '../../traffic/traffic-generator/traffic-generator.js';

export function buildBurstScenario({ random, durationMs = 8_000, requestRate = 4 }) {
  return {
    requests: generatePhasedRequests({
      random,
      phases: [
        { startMs: 0, endMs: durationMs * 0.35, requestRate },
        { startMs: durationMs * 0.35, endMs: durationMs * 0.65, requestRate: requestRate * 5 },
        { startMs: durationMs * 0.65, endMs: durationMs, requestRate },
      ],
      serviceTime: ({ random: rng }) => rng.integer(180, 340),
    }),
    serverEvents: [],
  };
}

