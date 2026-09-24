const serverColors = Object.freeze([
  '#0b56da',
  '#18784b',
  '#985b00',
  '#b24b36',
  '#7451b8',
  '#0e7b86',
]);

export function serverColor(index) {
  return serverColors[Math.max(0, Number(index) || 0) % serverColors.length];
}

export function serverProcessingState(server = {}) {
  if (server.health && server.health !== 'healthy') return 'unavailable';
  if (Number(server.latencyMultiplier ?? 1) > 1.5) return 'slow';
  if (Number(server.queueDepth ?? 0) > 0) return 'queued';
  if (Number(server.activeConnections ?? 0) > 0) return 'processing';
  return 'idle';
}

export function serverStateLabel(state) {
  return {
    idle: 'Idle',
    processing: 'Processing',
    queued: 'Queueing',
    slow: 'Slow response',
    unavailable: 'Unavailable',
  }[state] ?? 'Idle';
}

export { serverColors };
