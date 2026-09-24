import { eligibleServers } from '../common/eligible-servers.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { selected } from '../contract/decision-result.js';

export function createWeightedRoundRobin() {
  const currentWeights = new Map();

  return {
    key: 'weighted-round-robin',
    selectServer({ servers = [] }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();

      let totalWeight = 0;
      let winner;
      let winnerWeight = -Infinity;
      const scores = {};

      for (const server of eligible) {
        const weight = Number(server.weight ?? 1);
        if (!Number.isFinite(weight) || weight <= 0) {
          throw new TypeError(`Server ${server.id} has invalid weight ${server.weight}`);
        }
        totalWeight += weight;
        const current = (currentWeights.get(server.id) ?? 0) + weight;
        currentWeights.set(server.id, current);
        scores[server.id] = current;
        if (current > winnerWeight) {
          winner = server;
          winnerWeight = current;
        }
      }

      currentWeights.set(winner.id, currentWeights.get(winner.id) - totalWeight);
      return validateDecision(
        selected(winner.id, `${winner.name ?? winner.id} has the highest smooth weighted turn score.`, scores),
        eligible,
      );
    },
    reset() {
      currentWeights.clear();
    },
  };
}

