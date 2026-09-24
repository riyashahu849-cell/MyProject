import { eligibleServers } from '../common/eligible-servers.js';
import { stableHash } from '../common/stable-hash.js';
import { noServerDecision, validateDecision } from '../contract/algorithm-contract.js';
import { DecisionErrorCode, rejected, selected } from '../contract/decision-result.js';

export function createIpHash() {
  return {
    key: 'ip-hash',
    selectServer({ request = {}, servers = [] }) {
      const eligible = eligibleServers(servers);
      if (!eligible.length) return noServerDecision();
      if (!request.clientKey) {
        return rejected(DecisionErrorCode.INVALID_REQUEST, 'IP Hash requires request.clientKey.');
      }
      const hash = stableHash(request.clientKey);
      const winner = eligible[hash % eligible.length];
      return validateDecision(
        selected(winner.id, `Client ${request.clientKey} hashes to ${winner.name ?? winner.id}.`, { hash }),
        eligible,
      );
    },
    reset() {},
  };
}

