import { escapeHtml } from '../../app/dom/dom.js';

export function healthBadge(health = 'healthy') {
  return `<span class="health-badge health-${escapeHtml(health)}"><i aria-hidden="true"></i>${escapeHtml(health)}</span>`;
}

