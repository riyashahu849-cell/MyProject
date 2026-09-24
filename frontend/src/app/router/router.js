import { setActiveNavigation } from '../application-shell/application-shell.js';

export function createRouter({ outlet, routes, fallback = 'live' }) {
  let cleanup;
  async function render() {
    cleanup?.();
    const path = location.hash.replace(/^#\//, '').split('/')[0] || fallback;
    const handler = routes[path] ?? routes[fallback];
    setActiveNavigation(routes[path] ? path : fallback);
    outlet.setAttribute('aria-busy', 'true');
    cleanup = await handler(outlet) ?? undefined;
    outlet.setAttribute('aria-busy', 'false');
    window.scrollTo({ top: 0, left: 0 });
    outlet.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', render);
  render();
  return () => {
    cleanup?.();
    window.removeEventListener('hashchange', render);
  };
}
