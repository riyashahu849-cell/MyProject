import { eligibleServers } from '../common/eligible-servers.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { selected } from '../contract/decision-result.js';
import { createSeededRandom } from '../../simulator/traffic/seeded-random/seeded-random.js';

export function createRandom({ random = createSeededRandom(1) } = {}) {
  return {
    key: 'random',
    selectServer({ servers = [] }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();
      const index = Math.floor(random.next() * eligible.length);
      const winner = eligible[index];
      return validateDecision(selected(winner.id, `Seeded random draw selected slot ${index + 1} of ${eligible.length}.`), eligible);
    },
    reset() {
      random.reset?.();
    },
  };
}

