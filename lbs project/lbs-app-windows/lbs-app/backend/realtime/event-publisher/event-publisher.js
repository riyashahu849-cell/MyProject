export function createEventPublisher() {
  let io;
  return {
    attach(socketServer) {
      io = socketServer;
    },
    publishRunEvent(event) {
      io?.to(`run:${event.runId}`).emit('simulation.event', event);
    },
    publishRunSnapshot(runId, snapshot) {
      io?.to(`run:${runId}`).emit('run.snapshot', snapshot);
    },
    publishComparison(comparisonId, payload) {
      const event = {
        ...payload,
        schemaVersion: '1.0',
        comparisonId,
        runId: null,
        sequence: payload.completed ?? 0,
        occurredAt: new Date().toISOString(),
      };
      io?.to(`comparison:${comparisonId}`).emit('comparison.progress', event);
      if (payload.status === 'completed') io?.to(`comparison:${comparisonId}`).emit('comparison.completed', event);
    },
  };
}
