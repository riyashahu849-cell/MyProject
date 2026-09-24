async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
  });
  const contentType = response.headers.get('content-type') ?? '';
  const body = contentType.includes('json') ? await response.json() : await response.text();
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `Request failed with ${response.status}`);
    error.code = body?.error?.code;
    error.issues = body?.error?.issues;
    throw error;
  }
  return body;
}

export const api = Object.freeze({
  health: () => request('/api/health'),
  algorithms: () => request('/api/algorithms'),
  scenarios: () => request('/api/scenarios'),
  servers: () => request('/api/servers'),
  startRun: (config) => request('/api/runs', { method: 'POST', body: JSON.stringify(config) }),
  stopRun: (id) => request(`/api/runs/${id}/stop`, { method: 'POST', body: '{}' }),
  run: (id) => request(`/api/runs/${id}`),
  runs: ({ limit = 20, offset = 0 } = {}) => request(`/api/runs?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`),
  deleteRun: (id) => request(`/api/runs/${id}`, { method: 'DELETE' }),
  failServer: (runId, serverId) => request(`/api/runs/${runId}/servers/${serverId}/fail`, { method: 'POST', body: '{}' }),
  recoverServer: (runId, serverId) => request(`/api/runs/${runId}/servers/${serverId}/recover`, { method: 'POST', body: '{}' }),
  startComparison: (config) => request('/api/comparisons', { method: 'POST', body: JSON.stringify(config) }),
  comparison: (id) => request(`/api/comparisons/${id}`),
  stopComparison: (id) => request(`/api/comparisons/${id}/stop`, { method: 'POST', body: '{}' }),
});
