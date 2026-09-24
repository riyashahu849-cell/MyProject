export function generateFixedRateRequests({ random, durationMs, requestRate, serviceTime, clientKeys = ['client-1', 'client-2', 'client-3', 'client-4'] }) {
  const intervalMs = 1000 / requestRate;
  const requests = [];
  for (let sequence = 1, arrivalTimeMs = 0; arrivalTimeMs < durationMs; sequence += 1, arrivalTimeMs += intervalMs) {
    requests.push({
      id: `request-${sequence}`,
      sequence,
      arrivalTimeMs: Math.round(arrivalTimeMs),
      clientKey: clientKeys[(sequence - 1) % clientKeys.length],
      serviceTimeMs: Math.max(1, Math.round(serviceTime({ sequence, random }))),
    });
  }
  return requests;
}

export function generatePhasedRequests({ random, phases, serviceTime, clientKeys }) {
  const requests = [];
  let sequence = 1;
  for (const phase of phases) {
    const intervalMs = 1000 / phase.requestRate;
    for (let at = phase.startMs; at < phase.endMs; at += intervalMs) {
      requests.push({
        id: `request-${sequence}`,
        sequence,
        arrivalTimeMs: Math.round(at),
        clientKey: (clientKeys ?? ['client-1', 'client-2', 'client-3', 'client-4'])[(sequence - 1) % (clientKeys?.length ?? 4)],
        serviceTimeMs: Math.max(1, Math.round(serviceTime({ sequence, random }))),
      });
      sequence += 1;
    }
  }
  return requests;
}

