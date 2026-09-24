import { escapeHtml, formatDuration, formatNumber } from '../../app/dom/dom.js';
import { healthBadge } from '../health-badge/health-badge.js';
import { serverColor, serverProcessingState } from '../server-visual/server-visual.js';

export function renderServerRows(root, servers) {
  root.innerHTML = servers.map((server, index) => `
    <article class="server-row" data-server-row="${escapeHtml(server.id)}" data-state="${serverProcessingState(server)}" style="--server-color:${serverColor(index)}">
      <div class="server-identity"><span class="server-index">${escapeHtml(server.name?.slice(0, 1) ?? 'S')}</span><div><strong>${escapeHtml(server.name ?? server.id)}</strong><small>${escapeHtml(server.id)} · capacity ${escapeHtml(server.capacity ?? 1)}</small></div></div>
      <div data-health>${healthBadge(server.health)}</div>
      <dl>
        <div><dt>Active</dt><dd data-field="activeConnections">${formatNumber(server.activeConnections, 0)}</dd></div>
        <div><dt>Queue</dt><dd data-field="queueDepth">${formatNumber(server.queueDepth, 0)}</dd></div>
        <div><dt>Done</dt><dd data-field="completedCount">${formatNumber(server.completedCount, 0)}</dd></div>
        <div><dt>Avg response</dt><dd data-field="averageResponseMs">${formatDuration(server.averageResponseMs)}</dd></div>
      </dl>
      <div class="load-bars"><label>Simulated CPU <span data-field="simulatedCpuPct">${formatNumber(server.simulatedCpuPct)}%</span></label><progress data-progress="simulatedCpuPct" max="100" value="${Number(server.simulatedCpuPct ?? 0)}"></progress></div>
    </article>
  `).join('');
}

export function updateServerRows(root, servers) {
  for (const server of servers) {
    const row = root.querySelector(`[data-server-row="${CSS.escape(server.id)}"]`);
    if (!row) continue;
    row.dataset.state = serverProcessingState(server);
    row.querySelector('[data-health]').innerHTML = healthBadge(server.health);
    for (const field of ['activeConnections', 'queueDepth', 'completedCount']) row.querySelector(`[data-field="${field}"]`).textContent = formatNumber(server[field], 0);
    row.querySelector('[data-field="averageResponseMs"]').textContent = formatDuration(server.averageResponseMs);
    row.querySelector('[data-field="simulatedCpuPct"]').textContent = `${formatNumber(server.simulatedCpuPct)}%`;
    row.querySelector('[data-progress="simulatedCpuPct"]').value = Number(server.simulatedCpuPct ?? 0);
  }
}
