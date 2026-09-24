import Chart from 'chart.js/auto';
import { serverColors } from '../../components/server-visual/server-visual.js';

export function createDistributionChart(canvas, servers) {
  const chart = new Chart(canvas, {
    type: 'bar',
    data: { labels: servers.map((server) => server.name), datasets: [{ data: servers.map(() => 0), backgroundColor: servers.map((_, index) => serverColors[index % serverColors.length]), borderRadius: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, animation: { duration: 180 }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: 'rgba(18,20,24,.08)' } } } },
  });
  return {
    update(nextServers) { chart.data.labels = nextServers.map((server) => server.name); chart.data.datasets[0].data = nextServers.map((server) => server.completedCount ?? 0); chart.data.datasets[0].backgroundColor = nextServers.map((_, index) => serverColors[index % serverColors.length]); chart.update('none'); },
    reset() { chart.data.datasets[0].data = servers.map(() => 0); chart.update('none'); },
    destroy() { chart.destroy(); },
  };
}
