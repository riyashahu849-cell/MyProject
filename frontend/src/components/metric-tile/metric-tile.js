import { escapeHtml } from '../../app/dom/dom.js';

export function metricTile(label, value = '0', detail = '') {
  return `<div class="metric-tile"><span>${escapeHtml(label)}</span><strong data-metric="${escapeHtml(label)}">${escapeHtml(value)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ''}</div>`;
}

