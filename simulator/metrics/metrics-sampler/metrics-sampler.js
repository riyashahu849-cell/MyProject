export function scheduleMetricSamples(clock, { durationMs, intervalMs = 1_000, tailMs = 30_000 }) {
  for (let timeMs = 0; timeMs <= durationMs + tailMs; timeMs += intervalMs) {
    clock.schedule(timeMs, 'metric.sample', {}, 90);
  }
}

