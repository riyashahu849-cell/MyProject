import Chart from 'chart.js/auto';

export function createSystemLoadChart(canvas) {
  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        { label: 'Active work', data: [], borderColor: '#1267ff', tension: 0.3, pointRadius: 0, borderWidth: 2 },
        { label: 'Queued work', data: [], borderColor: '#d38a19', tension: 0.3, pointRadius: 0, borderWidth: 1.5 },
        { label: 'Failed requests', data: [], borderColor: '#c43d42', tension: 0.3, pointRadius: 0, borderWidth: 1.5 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 180 },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 8, boxHeight: 8, color: '#656660', font: { size: 9 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 6, color: '#656660' } },
        y: { beginAtZero: true, grid: { color: 'rgba(18,20,24,.08)' }, ticks: { precision: 0, color: '#656660' } },
      },
    },
  });

  return {
    update(sample) {
      chart.data.labels.push(`${(sample.simulationTimeMs / 1000).toFixed(1)}s`);
      chart.data.datasets[0].data.push(sample.system.activeConnections);
      chart.data.datasets[1].data.push(sample.system.queueDepth);
      chart.data.datasets[2].data.push(sample.system.failedRequests);
      if (chart.data.labels.length > 30) {
        chart.data.labels.shift();
        for (const dataset of chart.data.datasets) dataset.data.shift();
      }
      chart.update('none');
    },
    reset() {
      chart.data.labels = [];
      for (const dataset of chart.data.datasets) dataset.data = [];
      chart.update('none');
    },
    destroy() { chart.destroy(); },
  };
}
