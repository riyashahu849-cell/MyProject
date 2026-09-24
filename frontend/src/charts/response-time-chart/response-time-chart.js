import Chart from 'chart.js/auto';

export function createResponseTimeChart(canvas) {
  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels: [], datasets: [{ label: 'Average response (ms)', data: [], borderColor: '#1267ff', backgroundColor: 'rgba(18,103,255,.08)', fill: true, tension: 0.32, pointRadius: 0, borderWidth: 2 }] },
    options: chartOptions('ms'),
  });
  return timeline(chart, (sample) => {
    const completed = sample.servers.filter((server) => server.completedCount > 0);
    return completed.length ? completed.reduce((sum, server) => sum + Number(server.averageResponseMs), 0) / completed.length : 0;
  });
}

function chartOptions(unit) {
  return { responsive: true, maintainAspectRatio: false, animation: { duration: 180 }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => `${Math.round(context.raw)} ${unit}` } } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6, color: '#656660' } }, y: { beginAtZero: true, grid: { color: 'rgba(18,20,24,.08)' }, ticks: { color: '#656660' } } } };
}

function timeline(chart, value) {
  return {
    update(sample) {
      chart.data.labels.push(`${(sample.simulationTimeMs / 1000).toFixed(1)}s`);
      chart.data.datasets[0].data.push(value(sample));
      if (chart.data.labels.length > 30) { chart.data.labels.shift(); chart.data.datasets[0].data.shift(); }
      chart.update('none');
    },
    reset() { chart.data.labels = []; chart.data.datasets[0].data = []; chart.update('none'); },
    destroy() { chart.destroy(); },
  };
}

export { chartOptions, timeline };
