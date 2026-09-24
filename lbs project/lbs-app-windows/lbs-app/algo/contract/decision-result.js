export const DecisionErrorCode = Object.freeze({
  NO_HEALTHY_SERVER: 'NO_HEALTHY_SERVER',
  INVALID_REQUEST: 'INVALID_REQUEST',
});

export function selected(serverId, reason, scores = undefined) {
  return Object.freeze({ ok: true, serverId, reason, ...(scores ? { scores } : {}) });
}

export function rejected(code, message) {
  return Object.freeze({ ok: false, error: Object.freeze({ code, message }) });
}

