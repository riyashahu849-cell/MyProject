const paths = Object.freeze({
  activity: '<path d="M3 12h4l2.4-6 4.2 12 2.4-6h5"/>',
  compare: '<path d="M7 4v16M17 4v16M4 8l3-3 3 3M14 16l3 3 3-3"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/><path d="M5.8 5.8 3.5 4.5v3"/>',
  guide: '<path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H11v17H7.5A3.5 3.5 0 0 0 4 22V5.5ZM20 5.5A3.5 3.5 0 0 0 16.5 2H13v17h3.5A3.5 3.5 0 0 1 20 22V5.5Z"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  methodology: '<path d="M5 3h14v18H5zM8 7h8M8 11h5M8 15h8"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8.2A7 7 0 0 1 18.8 7M5.2 17A7 7 0 0 0 18 15.8"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  rerun: '<path d="M20 7v5h-5"/><path d="M18.8 7A8 8 0 1 0 20 15"/>',
  code: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>',
  file: '<path d="M6 2h8l4 4v16H6zM14 2v5h5M9 12h6M9 16h6"/>',
  trash: '<path d="M4 7h16M9 3h6l1 4H8l1-4ZM7 7l1 14h8l1-14M10 11v6M14 11v6"/>',
  chevronLeft: '<path d="m15 5-7 7 7 7"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  serverOff: '<rect x="4" y="4" width="16" height="6" rx="1"/><path d="M4 14h16v6H4zM8 7h.01M8 17h.01M3 3l18 18"/>',
  recover: '<path d="M20 7v5h-5"/><path d="M18.8 7A8 8 0 1 0 20 15"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  arrowRight: '<path d="M5 12h14M14 7l5 5-5 5"/>',
});

export function icon(name, className = '') {
  const path = paths[name];
  if (!path) throw new Error(`Unknown UI icon: ${name}`);
  return `<svg class="ui-icon${className ? ` ${className}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
}

export const iconNames = Object.freeze(Object.keys(paths));
