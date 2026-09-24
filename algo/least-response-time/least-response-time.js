import { eligibleServers } from '../common/eligible-servers.js';
import { createRotatingTieBreaker } from '../common/tie-breaker.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { selected } from '../contract/decision-result.js';

export function createLeastResponseTime({ defaultResponseMs = 100, activePenaltyMs = 20, alpha = 0.3 } = {}) {
  const estimates = new Map();
  const tieBreaker = createRotatingTieBreaker();
  return {
    key: 'least-response-time',
    selectServer({ servers = [], metrics = {} }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();
      const scores = Object.fromEntries(eligible.map((server) => {
        const estimate = estimates.get(server.id) ?? metrics?.[server.id]?.averageResponseMs ?? defaultResponseMs;
        const active = metrics?.[server.id]?.activeConnections ?? server.activeConnections ?? 0;
        return [server.id, Number((estimate + active * activePenaltyMs).toFixed(2))];
      }));
      const minimum = Math.min(...Object.values(scores));
      const winner = tieBreaker.choose(eligible.filter((server) => scores[server.id] === minimum));
      return validateDecision(
        selected(winner.id, `${winner.name ?? winner.id} has the lowest latency/load score (${minimum} ms).`, scores),
        eligible,
      );
    },
    onRequestComplete({ serverId, responseTimeMs }) {
      if (!Number.isFinite(responseTimeMs) || responseTimeMs < 0) return;
      const previous = estimates.get(serverId) ?? responseTimeMs;
      estimates.set(serverId, alpha * responseTimeMs + (1 - alpha) * previous);
    },
    reset() {
      estimates.clear();
      tieBreaker.reset();
    },
  };
}

