import { icon } from '../../components/icon/icon.js';

const navigation = [
  ['live', 'Live simulation', 'activity'],
  ['compare', 'Compare', 'compare'],
  ['history', 'Run history', 'history'],
  ['learn', 'Algorithm guide', 'guide'],
  ['about', 'About', 'about'],
  ['methodology', 'Methodology', 'methodology'],
];

export function renderApplicationShell(root) {
  root.innerHTML = `
    <div class="app-shell">
      <aside class="side-rail" aria-label="Primary navigation">
        <a class="brand" href="#/live" aria-label="LBS live simulation">
          <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
          <span><strong>LBS</strong><small>local systems lab</small></span>
        </a>
        <nav>${navigation.map(([path, label, iconName]) => `<a href="#/${path}" data-route="${path}">${icon(iconName)}<span>${label}</span></a>`).join('')}</nav>
        <div class="local-note"><span class="status-dot"></span><span>Loopback only<br><small>127.0.0.1</small></span></div>
      </aside>
      <main class="main-surface" id="page" tabindex="-1"></main>
    </div>
  `;
  return root.querySelector('#page');
}

export function setActiveNavigation(path) {
  document.querySelectorAll('[data-route]').forEach((link) => link.classList.toggle('active', link.dataset.route === path));
}
