export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function formatNumber(value, digits = 1) {
  return Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function formatDuration(value) {
  const milliseconds = Number(value ?? 0);
  return milliseconds >= 1000 ? `${formatNumber(milliseconds / 1000, 2)} s` : `${formatNumber(milliseconds, 0)} ms`;
}

