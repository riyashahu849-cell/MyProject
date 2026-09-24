import { eligibleServers } from '../common/eligible-servers.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { selected } from '../contract/decision-result.js';

export function createRoundRobin() {
  let cursor = 0;
  return {
    key: 'round-robin',
    selectServer({ servers = [] }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();
      const server = eligible[cursor % eligible.length];
      cursor = (cursor + 1) % Number.MAX_SAFE_INTEGER;
      return validateDecision(selected(server.id, `Next server in the cycle: ${server.name ?? server.id}.`), eligible);
    },
    reset() {
      cursor = 0;
    },
  };
}

