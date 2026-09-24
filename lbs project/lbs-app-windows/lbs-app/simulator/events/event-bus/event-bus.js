export function createEventBus({ runId, sink = () => {} }) {
  const events = [];
  let sequence = 0;
  return {
    emit(type, payload, simulationTimeMs) {
      const event = Object.freeze({
        schemaVersion: '1.0',
        runId,
        sequence: sequence += 1,
        type,
        simulationTimeMs,
        occurredAt: new Date().toISOString(),
        payload,
      });
      events.push(event);
      sink(event);
      return event;
    },
    all() {
      return [...events];
    },
  };
}
