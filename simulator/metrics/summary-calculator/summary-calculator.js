function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function coefficientOfVariation(values) {
  if (!values.length) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (mean === 0) return 0;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

export function calculateSummary({ manifest, finalResults, attemptResults, serverSnapshots, endTimeMs }, includeComparisonWindow = true) {
  const completed = [...finalResults.values()].filter((result) => result.status === 'completed');
  const failed = [...finalResults.values()].filter((result) => result.status === 'failed');
  const responseTimes = completed.map((result) => result.responseTimeMs);
  const queueWaitTimes = completed.map((result) => Number(result.queueWaitMs)).filter(Number.isFinite);
  const serviceTimes = completed.map((result) => Number(result.serviceTimeMs)).filter(Number.isFinite);
  const perServerCounts = Object.fromEntries(serverSnapshots.map((server) => [server.id, 0]));
  for (const result of completed) perServerCounts[result.serverId] = (perServerCounts[result.serverId] ?? 0) + 1;
  const clientDistributions = new Map();
  for (const result of completed) {
    if (!result.clientKey) continue;
    const counts = clientDistributions.get(result.clientKey) ?? new Map();
    counts.set(result.serverId, (counts.get(result.serverId) ?? 0) + 1);
    clientDistributions.set(result.clientKey, counts);
  }
  const affinityMatches = [...clientDistributions.values()].reduce((sum, counts) => sum + Math.max(...counts.values()), 0);
  const affinityTotal = [...clientDistributions.values()].reduce((sum, counts) => sum + [...counts.values()].reduce((inner, value) => inner + value, 0), 0);
  const capacityNormalizedCounts = serverSnapshots.map((server) => (perServerCounts[server.id] ?? 0) / Math.max(1, Number(server.capacity ?? 1)));
  const totalResponse = responseTimes.reduce((sum, value) => sum + value, 0);
  const totalAttempts = attemptResults.length;
  const runSeconds = Math.max(0.001, endTimeMs / 1000);

  const summary = {
    generatedRequests: manifest.requests.length,
    completedRequests: completed.length,
    failedRequests: failed.length,
    totalAttempts,
    retries: Math.max(0, totalAttempts - manifest.requests.length),
    meanResponseMs: round(responseTimes.length ? totalResponse / responseTimes.length : 0),
    medianResponseMs: round(percentile(responseTimes, 0.5)),
    p95ResponseMs: round(percentile(responseTimes, 0.95)),
    maxResponseMs: round(responseTimes.length ? Math.max(...responseTimes) : 0),
    meanQueueWaitMs: round(queueWaitTimes.length ? queueWaitTimes.reduce((sum, value) => sum + value, 0) / queueWaitTimes.length : 0),
    medianQueueWaitMs: round(percentile(queueWaitTimes, 0.5)),
    p95QueueWaitMs: round(percentile(queueWaitTimes, 0.95)),
    meanServiceMs: round(serviceTimes.length ? serviceTimes.reduce((sum, value) => sum + value, 0) / serviceTimes.length : 0),
    medianServiceMs: round(percentile(serviceTimes, 0.5)),
    p95ServiceMs: round(percentile(serviceTimes, 0.95)),
    throughputRps: round(completed.length / runSeconds),
    errorRatePct: round(manifest.requests.length ? (failed.length / manifest.requests.length) * 100 : 0),
    availabilityPct: round(manifest.requests.length ? (completed.length / manifest.requests.length) * 100 : 100),
    imbalanceCoefficient: round(coefficientOfVariation(Object.values(perServerCounts)), 4),
    capacityNormalizedImbalanceCoefficient: round(coefficientOfVariation(capacityNormalizedCounts), 4),
    affinityRatePct: round(affinityTotal ? (affinityMatches / affinityTotal) * 100 : 0),
    distribution: perServerCounts,
    durationMs: endTimeMs,
    warmupMs: Number(manifest.warmupMs ?? 0),
    perServer: serverSnapshots.map((server) => ({
      id: server.id,
      name: server.name,
      completedCount: perServerCounts[server.id] ?? 0,
      failedAttempts: server.failedAttempts,
      averageResponseMs: round(server.averageResponseMs),
      averageSimulatedCpuPct: round(Math.min(100, (server.totalServiceMs / Math.max(1, endTimeMs * server.capacity)) * 100)),
    })),
  };
  const warmupMs = Number(manifest.warmupMs ?? 0);
  if (includeComparisonWindow && warmupMs > 0) {
    const comparisonRequests = manifest.requests.filter((request) => request.arrivalTimeMs >= warmupMs);
    const ids = new Set(comparisonRequests.map((request) => request.id));
    const comparisonFinalResults = new Map([...finalResults].filter(([requestId]) => ids.has(requestId)));
    const comparisonAttempts = attemptResults.filter((result) => ids.has(result.requestId));
    summary.comparisonWindow = calculateSummary({
      manifest: { ...manifest, requests: comparisonRequests, warmupMs: 0 },
      finalResults: comparisonFinalResults,
      attemptResults: comparisonAttempts,
      serverSnapshots,
      endTimeMs: Math.max(1, endTimeMs - warmupMs),
    }, false);
  }
  return summary;
}

export { coefficientOfVariation, percentile };
