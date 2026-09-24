import Chart from 'chart.js/auto';
import { serverColors } from '../../components/server-visual/server-visual.js';

function datasetsFor(servers) {
  return servers.map((server, index) => ({
    serverId: server.id,
    label: server.name,
    data: [],
    borderColor: serverColors[index % serverColors.length],
    backgroundColor: serverColors[index % serverColors.length],
    borderWidth: 2,
    pointRadius: 0,
    tension: 0.26,
    stepped: true,
  }));
}

export function createServerActiveChart(canvas, servers) {
  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels: [], datasets: datasetsFor(servers) },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 160 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 9, boxHeight: 2, color: '#656660', font: { size: 9 } } },
        tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${context.raw} active request${context.raw === 1 ? '' : 's'}` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 8, color: '#656660' }, title: { display: true, text: 'Run time', color: '#656660', font: { size: 9 } } },
        y: { beginAtZero: true, grid: { color: 'rgba(18,20,24,.08)' }, ticks: { precision: 0, color: '#656660' }, title: { display: true, text: 'Requests being processed', color: '#656660', font: { size: 9 } } },
      },
    },
  });

  function syncMetadata() {
    canvas.dataset.seriesCount = String(chart.data.datasets.length);
    canvas.dataset.sampleCount = String(chart.data.labels.length);
  }
  syncMetadata();

  return {
    update(sample) {
      chart.data.labels.push(`${(sample.simulationTimeMs / 1000).toFixed(1)}s`);
      const snapshots = new Map(sample.servers.map((server) => [server.id, server]));
      for (const dataset of chart.data.datasets) dataset.data.push(Number(snapshots.get(dataset.serverId)?.activeConnections ?? 0));
      if (chart.data.labels.length > 30) {
        chart.data.labels.shift();
        for (const dataset of chart.data.datasets) dataset.data.shift();
      }
      syncMetadata();
      chart.update('none');
    },
    reset(nextServers = servers) {
      chart.data.labels = [];
      chart.data.datasets = datasetsFor(nextServers);
      syncMetadata();
      chart.update('none');
    },
    destroy() { chart.destroy(); },
  };
}
