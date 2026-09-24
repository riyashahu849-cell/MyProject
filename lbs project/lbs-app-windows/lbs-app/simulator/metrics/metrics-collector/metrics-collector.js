export function createMetricsCollector({ pool, finalResults, generatedRequests }) {
  return {
    sample(simulationTimeMs) {
      const servers = pool.snapshots();
      const completed = [...finalResults.values()].filter((result) => result.status === 'completed').length;
      const failed = [...finalResults.values()].filter((result) => result.status === 'failed').length;
      return {
        simulationTimeMs,
        servers,
        system: {
          generatedRequests,
          finalizedRequests: finalResults.size,
          completedRequests: completed,
          failedRequests: failed,
          activeConnections: servers.reduce((sum, server) => sum + server.activeConnections, 0),
          queueDepth: servers.reduce((sum, server) => sum + server.queueDepth, 0),
        },
      };
    },
  };
}

