import { escapeHtml } from '../../app/dom/dom.js';

export function createEventLog(root, limit = 80) {
  const events = [];
  root.innerHTML = '<ol class="event-list"></ol>';
  return {
    push(event) {
      if (!['run.started', 'run.completed', 'run.failed', 'run.stopped', 'server.health_changed', 'request.failed', 'request.retried'].includes(event.type)) return;
      events.unshift(event);
      events.splice(limit);
      root.querySelector('ol').innerHTML = events.map((item) => `
        <li><time>${(Number(item.simulationTimeMs ?? 0) / 1000).toFixed(2)}s</time><span>${escapeHtml(item.type)}</span><small>${escapeHtml(item.payload?.serverId ?? item.payload?.requestId ?? '')}</small></li>
      `).join('');
    },
    clear() { events.length = 0; root.querySelector('ol').innerHTML = ''; },
  };
}

