import { eligibleServers } from '../common/eligible-servers.js';
import { createRotatingTieBreaker } from '../common/tie-breaker.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { selected } from '../contract/decision-result.js';

function activeFor(server, metrics) {
  return metrics?.[server.id]?.activeConnections ?? server.activeConnections ?? 0;
}

export function createLeastConnections() {
  const tieBreaker = createRotatingTieBreaker();
  return {
    key: 'least-connections',
    selectServer({ servers = [], metrics = {} }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();
      const scores = Object.fromEntries(eligible.map((server) => [server.id, activeFor(server, metrics)]));
      const minimum = Math.min(...Object.values(scores));
      const tied = eligible.filter((server) => scores[server.id] === minimum);
      const winner = tieBreaker.choose(tied);
      return validateDecision(
        selected(winner.id, `${winner.name ?? winner.id} has ${minimum} active request${minimum === 1 ? '' : 's'}.`, scores),
        eligible,
      );
    },
    reset() {
      tieBreaker.reset();
    },
  };
}

