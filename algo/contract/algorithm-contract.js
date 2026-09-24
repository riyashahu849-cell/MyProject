import { DecisionErrorCode, rejected } from './decision-result.js';

export function noServerDecision() {
  return rejected(DecisionErrorCode.NO_HEALTHY_SERVER, 'No enabled, healthy server is available.');
}

export function assertAlgorithm(algorithm) {
  if (!algorithm || typeof algorithm.selectServer !== 'function' || typeof algorithm.reset !== 'function') {
    throw new TypeError('An algorithm must expose selectServer(context) and reset().');
  }
  return algorithm;
}

export function validateDecision(decision, eligibleServers) {
  if (!decision?.ok) return decision;
  if (!eligibleServers.some((server) => server.id === decision.serverId)) {
    throw new Error(`Algorithm selected ineligible server ${decision.serverId}`);
  }
  if (!decision.reason) throw new Error('Algorithm decisions require a human-readable reason.');
  return decision;
}

