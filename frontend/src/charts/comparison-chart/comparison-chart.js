import Chart from 'chart.js/auto';

export function createComparisonChart(canvas) {
  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels: [], datasets: [{ label: 'p95 response (ms)', data: [], backgroundColor: '#1267ff', borderRadius: 3 }] },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, title: { display: true, text: 'p95 response time (ms)' }, grid: { color: 'rgba(18,20,24,.08)' } }, y: { grid: { display: false } } } },
  });
  return {
    update(results) { chart.data.labels = results.map((item) => item.algorithmKey); chart.data.datasets[0].data = results.map((item) => item.summary.p95ResponseMs); chart.update(); },
    destroy() { chart.destroy(); },
  };
}
