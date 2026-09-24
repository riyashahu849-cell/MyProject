import { escapeHtml, formatNumber } from '../../app/dom/dom.js';
import { healthBadge } from '../health-badge/health-badge.js';
import { serverColor, serverProcessingState, serverStateLabel } from '../server-visual/server-visual.js';

function requestSequence(requestId) {
  const value = String(requestId ?? '').match(/\d+/)?.[0];
  return value ? `#${value}` : '•';
}

export function createTopologyView(root, initialServers) {
  let servers = initialServers;
  let arrivedCount = 0;
  let routedCount = 0;
  const timers = new Set();

  root.innerHTML = `
    <div class="topology-status-legend" aria-label="Server processing state legend">
      <span><i data-legend="processing"></i>Processing</span>
      <span><i data-legend="queued"></i>Queueing</span>
      <span><i data-legend="slow"></i>Slow</span>
      <span><i data-legend="unavailable"></i>Unavailable</span>
    </div>
    <div class="topology-canvas">
      <svg class="topology-routes" aria-hidden="true"><path data-route="ingress"></path>${servers.map((server, index) => `<path data-route="${escapeHtml(server.id)}" style="--server-color:${serverColor(index)}"></path>`).join('')}</svg>
      <div class="topology-node client-node" data-node="client"><span>01</span><strong>Traffic</strong><small><span data-flow-arrived>0</span> arrivals visualized</small></div>
      <div class="topology-node balancer-node" data-node="balancer"><span class="balancer-glyph"><i></i><i></i><i></i></span><strong>Balancer</strong><small data-algorithm-label>choose an algorithm</small><em><span data-flow-routed>0</span> routes visualized</em></div>
      <div class="topology-servers">${servers.map((server, index) => `
        <div class="topology-node server-node" data-node="${escapeHtml(server.id)}" data-state="idle" style="--server-color:${serverColor(index)}">
          <div data-topology-health>${healthBadge(server.health)}</div>
          <span class="server-state"><i></i><span data-topology-state>Idle</span></span>
          <strong>${escapeHtml(server.name)}</strong>
          <small><span data-topology-active>0</span> active · <span data-topology-queue>0</span> queued</small>
          <span class="server-completion"><i data-topology-distribution></i></span>
          <em><span data-topology-count>0</span> done</em>
        </div>`).join('')}</div>
      <div class="pulse-layer" aria-hidden="true"></div>
    </div>
  `;

  const canvas = root.querySelector('.topology-canvas');
  const routeLayer = root.querySelector('.topology-routes');

  function drawRoutes() {
    const canvasBox = canvas?.getBoundingClientRect();
    const clientBox = root.querySelector('[data-node="client"]')?.getBoundingClientRect();
    const balancerBox = root.querySelector('[data-node="balancer"]')?.getBoundingClientRect();
    if (!canvasBox?.width || !clientBox || !balancerBox) return;
    routeLayer.setAttribute('viewBox', `0 0 ${canvasBox.width} ${canvasBox.height}`);
    const point = (box, side) => ({
      x: (side === 'right' ? box.right : side === 'left' ? box.left : box.left + box.width / 2) - canvasBox.left,
      y: box.top + box.height / 2 - canvasBox.top,
    });
    const clientStart = point(clientBox, 'right');
    const balancerEnd = point(balancerBox, 'left');
    root.querySelector('[data-route="ingress"]')?.setAttribute('d', `M ${clientStart.x} ${clientStart.y} L ${balancerEnd.x} ${balancerEnd.y}`);
    const start = point(balancerBox, 'right');
    for (const server of servers) {
      const node = root.querySelector(`[data-node="${CSS.escape(server.id)}"]`);
      const path = root.querySelector(`[data-route="${CSS.escape(server.id)}"]`);
      if (!node || !path) continue;
      const end = point(node.getBoundingClientRect(), 'left');
      const curve = Math.max(24, (end.x - start.x) * 0.48);
      path.setAttribute('d', `M ${start.x} ${start.y} C ${start.x + curve} ${start.y}, ${end.x - curve} ${end.y}, ${end.x} ${end.y}`);
    }
  }

  function animateRoute(routeId, requestId, color) {
    const path = root.querySelector(`[data-route="${CSS.escape(routeId)}"]`);
    if (!path || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!path.getAttribute('d')) drawRoutes();
    const pulse = document.createElement('i');
    pulse.className = 'request-token';
    pulse.textContent = requestSequence(requestId);
    pulse.title = `${requestId} in transit`;
    pulse.style.setProperty('--request-color', color);
    pulse.style.offsetPath = `path("${path.getAttribute('d')}")`;
    const pulseLayer = root.querySelector('.pulse-layer');
    while (pulseLayer.childElementCount >= 10) pulseLayer.firstElementChild?.remove();
    pulseLayer.append(pulse);
    pulse.animate([
      { offsetDistance: '0%', opacity: 0, transform: 'scale(.7)' },
      { opacity: 1, offset: 0.12, transform: 'scale(1)' },
      { opacity: 1, offset: 0.82, transform: 'scale(1)' },
      { offsetDistance: '100%', opacity: 0, transform: 'scale(.72)' },
    ], { duration: routeId === 'ingress' ? 480 : 720, easing: 'cubic-bezier(.22,.72,.25,1)' }).finished.finally(() => pulse.remove());
  }

  function flashRoute(serverId) {
    const node = root.querySelector(`[data-node="${CSS.escape(serverId)}"]`);
    const path = root.querySelector(`[data-route="${CSS.escape(serverId)}"]`);
    node?.classList.add('route-selected');
    path?.classList.add('route-selected');
    const timer = setTimeout(() => {
      node?.classList.remove('route-selected');
      path?.classList.remove('route-selected');
      timers.delete(timer);
    }, 820);
    timers.add(timer);
  }

  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(drawRoutes) : null;
  resizeObserver?.observe(canvas);
  requestAnimationFrame(drawRoutes);

  return {
    setAlgorithm(label) { root.querySelector('[data-algorithm-label]').textContent = label; },
    requestArrived(requestId) {
      arrivedCount += 1;
      root.querySelector('[data-flow-arrived]').textContent = formatNumber(arrivedCount, 0);
      animateRoute('ingress', requestId, '#0b56da');
    },
    routed(requestId, serverId) {
      const serverIndex = Math.max(0, servers.findIndex((server) => server.id === serverId));
      routedCount += 1;
      root.querySelector('[data-flow-routed]').textContent = formatNumber(routedCount, 0);
      animateRoute(serverId, requestId, serverColor(serverIndex));
      flashRoute(serverId);
    },
    update(nextServers) {
      servers = nextServers;
      const maxCompleted = Math.max(1, ...servers.map((server) => Number(server.completedCount ?? 0)));
      for (const server of servers) {
        const node = root.querySelector(`[data-node="${CSS.escape(server.id)}"]`);
        if (!node) continue;
        const state = serverProcessingState(server);
        node.dataset.state = state;
        const route = root.querySelector(`[data-route="${CSS.escape(server.id)}"]`);
        if (route) route.dataset.state = state;
        node.querySelector('[data-topology-health]').innerHTML = healthBadge(server.health);
        node.querySelector('[data-topology-state]').textContent = serverStateLabel(state);
        node.querySelector('[data-topology-active]').textContent = formatNumber(server.activeConnections, 0);
        node.querySelector('[data-topology-queue]').textContent = formatNumber(server.queueDepth, 0);
        node.querySelector('[data-topology-count]').textContent = formatNumber(server.completedCount, 0);
        node.querySelector('[data-topology-distribution]').style.width = `${(Number(server.completedCount ?? 0) / maxCompleted) * 100}%`;
      }
    },
    destroy() {
      resizeObserver?.disconnect();
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
