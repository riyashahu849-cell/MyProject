import Chart from 'chart.js/auto';

const colors = ['#0b56da', '#18784b', '#985b00'];

function cumulative(sequence, names) {
  const counts = Object.fromEntries(names.map((name) => [name, 0]));
  return names.map((name) => ({
    label: name,
    data: sequence.map((selected) => {
      if (selected === name) counts[name] += 1;
      return counts[name];
    }),
  }));
}

export const curveDefinitions = Object.freeze({
  'round-robin': {
    title: 'Cumulative assignments stay nearly parallel',
    axis: 'Assigned requests',
    labels: Array.from({ length: 12 }, (_, index) => `${index + 1}`),
    datasets: cumulative(['Atlas', 'Beacon', 'Comet', 'Atlas', 'Beacon', 'Comet', 'Atlas', 'Beacon', 'Comet', 'Atlas', 'Beacon', 'Comet'], ['Atlas', 'Beacon', 'Comet']),
    reading: 'Each line rises once every three requests. Equal turns produce equal counts when all servers stay eligible.',
  },
  'weighted-round-robin': {
    title: 'Line slope follows configured weight',
    axis: 'Assigned requests',
    labels: Array.from({ length: 12 }, (_, index) => `${index + 1}`),
    datasets: cumulative(['Comet', 'Beacon', 'Atlas', 'Comet', 'Beacon', 'Comet', 'Comet', 'Beacon', 'Atlas', 'Comet', 'Beacon', 'Comet'], ['Atlas', 'Beacon', 'Comet'])
      .map((dataset, index) => ({ ...dataset, label: ['Atlas · weight 1', 'Beacon · weight 2', 'Comet · weight 3'][index] })),
    reading: 'A 1:2:3 pool gives the highest-weight server the steepest cumulative assignment curve.',
  },
  'least-connections': {
    title: 'The lowest active-work line becomes eligible first',
    axis: 'Active requests',
    labels: ['0', '1', '2', '3', '4', '5', '6', '7'],
    datasets: [
      { label: 'Atlas · long jobs', data: [3, 3, 3, 2, 2, 1, 1, 0] },
      { label: 'Beacon', data: [1, 2, 2, 2, 1, 2, 1, 1] },
      { label: 'Comet', data: [2, 2, 1, 2, 2, 1, 2, 1] },
    ],
    reading: 'New work is directed toward the lowest line. A busy server is naturally avoided until its active count falls.',
  },
  'least-response-time': {
    title: 'A slowing server develops a higher routing score',
    axis: 'Latency + load score (ms)',
    labels: ['0', '1', '2', '3', '4', '5', '6', '7'],
    datasets: [
      { label: 'Atlas · slows', data: [82, 84, 88, 210, 202, 184, 155, 126] },
      { label: 'Beacon', data: [98, 97, 96, 99, 101, 98, 97, 96] },
      { label: 'Comet', data: [112, 110, 109, 111, 110, 108, 109, 108] },
    ],
    reading: 'When Atlas slows, its score spikes. Lower-scored servers receive more work until feedback shows recovery.',
  },
  'ip-hash': {
    title: 'Each client remains on one server index',
    axis: 'Selected server index',
    labels: ['1', '2', '3', '4', '5', '6', '7', '8'],
    datasets: [
      { label: 'Client A', data: [1, 1, 1, 1, 1, 1, 1, 1] },
      { label: 'Client B', data: [2, 2, 2, 2, 2, 2, 2, 2] },
      { label: 'Client C', data: [3, 3, 3, 3, 3, 3, 3, 3] },
    ],
    reading: 'Flat lines represent affinity: the same client key keeps selecting the same server while membership is unchanged.',
  },
  random: {
    title: 'Seeded choices are repeatable but locally uneven',
    axis: 'Assigned requests',
    labels: Array.from({ length: 12 }, (_, index) => `${index + 1}`),
    datasets: cumulative(['Beacon', 'Atlas', 'Beacon', 'Comet', 'Comet', 'Atlas', 'Beacon', 'Beacon', 'Atlas', 'Comet', 'Atlas', 'Comet'], ['Atlas', 'Beacon', 'Comet']),
    reading: 'Short-run curves wobble. The injected seed makes the wobble repeatable so Random remains a fair baseline.',
  },
});

export function createAlgorithmCurveChart(canvas, algorithmKey) {
  const definition = curveDefinitions[algorithmKey];
  if (!definition) throw new Error(`No teaching curve exists for ${algorithmKey}`);
  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: definition.labels,
      datasets: definition.datasets.map((dataset, index) => ({
        ...dataset,
        borderColor: colors[index % colors.length],
        backgroundColor: colors[index % colors.length],
        borderWidth: 1.8,
        pointRadius: 1.5,
        pointHoverRadius: 3,
        tension: algorithmKey === 'ip-hash' ? 0 : 0.18,
        stepped: ['round-robin', 'weighted-round-robin', 'least-connections', 'random'].includes(algorithmKey),
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 260 },
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 8, boxHeight: 2, color: '#656660', font: { size: 8 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 6, color: '#656660', font: { size: 8 } }, title: { display: true, text: 'Request sequence', color: '#656660', font: { size: 8 } } },
        y: { beginAtZero: true, grid: { color: 'rgba(18,20,24,.08)' }, ticks: { precision: 0, color: '#656660', font: { size: 8 } }, title: { display: true, text: definition.axis, color: '#656660', font: { size: 8 } } },
      },
    },
  });
  return { destroy() { chart.destroy(); } };
}
