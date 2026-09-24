export function createSimulationClock() {
  const queue = [];
  let order = 0;
  let now = 0;

  function sortQueue() {
    queue.sort((a, b) => a.timeMs - b.timeMs || a.priority - b.priority || a.order - b.order);
  }

  return {
    get now() {
      return now;
    },
    schedule(timeMs, type, payload = {}, priority = 10) {
      if (!Number.isFinite(timeMs) || timeMs < now) throw new Error(`Cannot schedule ${type} at ${timeMs} from ${now}`);
      queue.push({ timeMs, type, payload, priority, order: order += 1 });
      sortQueue();
    },
    next() {
      const event = queue.shift();
      if (event) now = event.timeMs;
      return event;
    },
    peek() {
      return queue[0];
    },
    hasEvents() {
      return queue.length > 0;
    },
    size() {
      return queue.length;
    },
  };
}

