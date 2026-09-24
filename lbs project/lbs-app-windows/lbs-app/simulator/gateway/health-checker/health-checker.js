export function createHealthChecker(serverConfigs, {
  intervalMs = 500,
  failureThreshold = 2,
  recoveryThreshold = 2,
  onChange = () => {},
} = {}) {
  const states = new Map(serverConfigs.map((server) => [server.id, {
    id: server.id,
    health: 'healthy',
    failures: 0,
    successes: recoveryThreshold,
    lastCheckedAt: null,
  }]));
  let timer;

  function change(id, health) {
    const state = states.get(id);
    if (state.health === health) return;
    state.health = health;
    onChange({ serverId: id, health, occurredAt: new Date().toISOString() });
  }

  function recordSuccess(id) {
    const state = states.get(id);
    if (!state) return;
    state.failures = 0;
    state.successes += 1;
    state.lastCheckedAt = Date.now();
    if (state.health !== 'healthy' && state.successes >= recoveryThreshold) change(id, 'healthy');
    else if (state.health === 'unhealthy') change(id, 'recovering');
  }

  function recordFailure(id) {
    const state = states.get(id);
    if (!state) return;
    state.successes = 0;
    state.failures += 1;
    state.lastCheckedAt = Date.now();
    if (state.failures >= failureThreshold) change(id, 'unhealthy');
    else if (state.health === 'healthy') change(id, 'suspected');
  }

  async function probe() {
    await Promise.all(serverConfigs.map(async (server) => {
      try {
        const response = await fetch(`http://${server.host}:${server.port}/health`, { signal: AbortSignal.timeout(Math.max(200, intervalMs - 50)) });
        if (response.ok) recordSuccess(server.id);
        else recordFailure(server.id);
      } catch {
        recordFailure(server.id);
      }
    }));
  }

  return {
    start() {
      if (timer) return;
      probe();
      timer = setInterval(probe, intervalMs);
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
    recordSuccess,
    recordFailure,
    markUnhealthy(id) {
      const state = states.get(id);
      if (!state) return false;
      state.failures = failureThreshold;
      state.successes = 0;
      change(id, 'unhealthy');
      return true;
    },
    markHealthy(id) {
      const state = states.get(id);
      if (!state) return false;
      state.failures = 0;
      state.successes = recoveryThreshold;
      change(id, 'healthy');
      return true;
    },
    snapshots() {
      return serverConfigs.map((server) => ({ ...server, ...(states.get(server.id) ?? { health: 'unhealthy' }) }));
    },
  };
}
