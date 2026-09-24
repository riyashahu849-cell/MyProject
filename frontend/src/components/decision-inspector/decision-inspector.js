import { escapeHtml } from '../../app/dom/dom.js';

export function renderDecisionInspector(root) {
  root.innerHTML = `<div class="inspector-empty"><span>Decision inspector</span><p>Start a run to see why each server is selected.</p></div>`;
  return {
    update(event, servers = []) {
      const payload = event.payload ?? {};
      const server = servers.find((item) => item.id === payload.serverId);
      root.innerHTML = `
        <span class="eyebrow">Latest route · request ${escapeHtml(payload.requestId?.replace('request-', '#') ?? '')}</span>
        <strong class="decision-server">${escapeHtml(server?.name ?? payload.serverId ?? 'No server')}</strong>
        <p>${escapeHtml(payload.reason ?? payload.error?.message ?? 'No eligible server was available.')}</p>
        <p class="eligible-line"><strong>Eligible:</strong> ${(payload.eligibleServerIds ?? []).map((id) => escapeHtml(servers.find((item) => item.id === id)?.name ?? id)).join(', ') || 'none'}</p>
        ${payload.scores ? `<dl class="score-list">${Object.entries(payload.scores).map(([id, score]) => `<div><dt>${escapeHtml(servers.find((item) => item.id === id)?.name ?? id)}</dt><dd>${escapeHtml(score)}</dd></div>`).join('')}</dl>` : ''}
      `;
    },
  };
}
