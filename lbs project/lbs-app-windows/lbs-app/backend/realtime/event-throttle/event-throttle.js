const immediateTypes = new Set(['run.started', 'run.completed', 'run.failed', 'run.stopped', 'server.health_changed']);

export function createEventThrottle({ publish, batchMs = 100 }) {
  let buffer = [];
  let timer;
  let batchRunId;

  function flush() {
    if (buffer.length) {
      const last = buffer.at(-1);
      publish({
        schemaVersion: '1.0',
        runId: batchRunId,
        sequence: last.sequence ?? 0,
        type: 'event.batch',
        simulationTimeMs: last.simulationTimeMs ?? 0,
        occurredAt: new Date().toISOString(),
        events: buffer.splice(0, buffer.length),
      });
    }
    timer = undefined;
  }

  return {
    push(event) {
      if (immediateTypes.has(event.type)) {
        flush();
        publish(event);
        return;
      }
      batchRunId = event.runId;
      buffer.push(event);
      if (!timer) timer = setTimeout(flush, batchMs);
    },
    flush,
    close() {
      clearTimeout(timer);
      flush();
    },
  };
}
