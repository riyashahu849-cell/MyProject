import Chart from 'chart.js/auto';
import { chartOptions, timeline } from '../response-time-chart/response-time-chart.js';

export function createThroughputChart(canvas) {
  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels: [], datasets: [{ label: 'Completed requests', data: [], borderColor: '#16181d', tension: 0.3, pointRadius: 0, borderWidth: 2 }] },
    options: chartOptions('requests'),
  });
  let previous = 0;
  const api = timeline(chart, (sample) => {
    const current = sample.system.completedRequests;
    const delta = current - previous;
    previous = current;
    return delta;
  });
  const reset = api.reset;
  api.reset = () => { previous = 0; reset(); };
  return api;
}

