export function createLocalRequestLogger(logger) {
  return (request, response, next) => {
    const startedAt = performance.now();
    response.once('finish', () => {
      logger?.info?.(JSON.stringify({
        type: 'http.request',
        method: request.method,
        path: request.path,
        status: response.statusCode,
        durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        occurredAt: new Date().toISOString(),
      }));
    });
    next();
  };
}
