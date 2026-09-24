export async function forwardRequest(server, work, { timeoutMs = 12_000 } = {}) {
  if (server.host !== '127.0.0.1') {
    const error = new Error(`Refusing non-local worker target ${server.host}`);
    error.code = 'NON_LOCAL_WORKER';
    throw error;
  }
  const startedAt = Date.now();
  const response = await fetch(`http://${server.host}:${server.port}/work`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(work),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error?.code ?? `Worker ${server.id} returned ${response.status}`);
    error.code = body.error?.code ?? 'WORKER_REQUEST_FAILED';
    error.status = response.status;
    throw error;
  }
  return { ...body, gatewayElapsedMs: Date.now() - startedAt };
}
