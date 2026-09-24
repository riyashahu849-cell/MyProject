import { api } from '../../api/api-client/api-client.js';
import { createDistributionChart } from '../../charts/distribution-chart/distribution-chart.js';
import { createResponseTimeChart } from '../../charts/response-time-chart/response-time-chart.js';
import { createServerActiveChart } from '../../charts/server-active-chart/server-active-chart.js';
import { createServerCompletedChart } from '../../charts/server-completed-chart/server-completed-chart.js';
import { createThroughputChart } from '../../charts/throughput-chart/throughput-chart.js';
import { createSystemLoadChart } from '../../charts/system-load-chart/system-load-chart.js';
import { renderDecisionInspector } from '../../components/decision-inspector/decision-inspector.js';
import { createEventLog } from '../../components/event-log/event-log.js';
import { createLiveSummary } from '../../components/live-summary/live-summary.js';
import { metricTile } from '../../components/metric-tile/metric-tile.js';
import { renderRunControls } from '../../components/run-controls/run-controls.js';
import { renderServerRows, updateServerRows } from '../../components/server-card/server-card.js';
import { createTopologyView } from '../../components/topology-view/topology-view.js';
import { icon } from '../../components/icon/icon.js';
import { formatDuration, formatNumber } from '../../app/dom/dom.js';

function normalizeServers(servers) {
  return servers.map((server) => ({
    ...server,
    weight: Number(server.weight ?? 1),
    capacity: Number(server.capacity ?? 1),
    health: server.health ?? 'healthy',
    activeConnections: Number(server.activeConnections ?? 0),
    queueDepth: Number(server.queueDepth ?? 0),
    completedCount: Number(server.completedCount ?? 0),
    averageResponseMs: Number(server.averageResponseMs ?? 0),
    simulatedCpuPct: Number(server.simulatedCpuPct ?? 0),
  }));
}

export async function renderLiveSimulation(outlet, context) {
  outlet.innerHTML = `
    <section class="page-head">
      <div><span class="eyebrow">Realtime algorithm lab</span><h1>Live simulation</h1><p>Watch each request become a routing decision, then inspect the effect on queues, latency, and health.</p></div>
      <div class="connection-state"><span></span> API and local database ready</div>
    </section>
    <section class="live-layout">
      <aside class="control-panel"><div class="section-label"><span>01</span> Run configuration</div><div id="run-controls"></div><div class="teaching-note"><strong>Reading the lab</strong><p>Virtual mode is deterministic. HTTP mode measures actual loopback timing through the gateway and worker processes.</p></div></aside>
      <div class="live-workspace">
        <div class="metric-strip">
          ${metricTile('Completed', '0', 'client requests')}
          ${metricTile('Median latency', '0 ms', 'current run')}
          ${metricTile('Active', '0', 'across servers')}
          ${metricTile('Availability', '—', 'successful / generated')}
        </div>
        <section class="topology-section">
          <div class="section-bar"><div><span class="section-label"><span>02</span> Request path</span><h2>Routing topology</h2></div><button class="button-quiet" data-action="pause-animation">${icon('pause')} <span data-action-label>Pause animation</span></button></div>
          <div class="topology-live-grid">
            <div id="topology"></div>
            <article class="topology-curve">
              <span class="eyebrow">One line per server</span>
              <h3>Requests served over time</h3>
              <p>Each curve is the cumulative completed-request count from live worker samples.</p>
              <div class="topology-curve-frame"><canvas id="server-completed-chart" role="img" aria-label="Cumulative requests served over time for each server"></canvas></div>
            </article>
          </div>
        </section>
        <section class="server-section">
          <div class="section-bar"><div><span class="section-label"><span>03</span> Worker state</span><h2>Local servers</h2></div><span class="source-label">Simulated CPU · measured timing in HTTP mode</span></div>
          <div id="server-rows"></div>
        </section>
        <section class="chart-grid">
          <article class="chart-wide"><span class="eyebrow">Requests being processed per server</span><p class="chart-caption">Each line is the exact active-request count from a worker metric sample.</p><div class="chart-frame"><canvas id="server-active-chart" role="img" aria-label="Active requests over time for each server"></canvas></div></article>
          <article><span class="eyebrow">Latency over time</span><div class="chart-frame"><canvas id="response-chart"></canvas></div></article>
          <article><span class="eyebrow">Completions per sample</span><div class="chart-frame"><canvas id="throughput-chart"></canvas></div></article>
          <article><span class="eyebrow">Completed distribution</span><div class="chart-frame"><canvas id="distribution-chart"></canvas></div></article>
          <article><span class="eyebrow">Active, queued &amp; failed</span><div class="chart-frame"><canvas id="system-load-chart"></canvas></div></article>
        </section>
      </div>
      <aside class="inspector-panel">
        <div class="section-label"><span>04</span> Explain the choice</div>
        <div id="decision-inspector" class="decision-inspector"></div>
        <section class="live-summary-section">
          <div class="section-label"><span>05</span> Live run summary</div>
          <div id="live-summary"></div>
        </section>
        <div class="event-head"><span class="eyebrow">Run events</span><small>failures and lifecycle</small></div>
        <div id="event-log"></div>
      </aside>
    </section>
  `;

  let servers = normalizeServers(context.servers);
  let currentRunId;
  let currentMode = 'virtual';
  let unsubscribeSocket;
  const unsubscribeConnection = context.realtime.onConnectionChange(({ connected, message }) => {
    const state = outlet.querySelector('.connection-state');
    if (!state) return;
    state.classList.toggle('disconnected', !connected);
    state.lastChild.textContent = ` ${message}`;
  });
  let animationPaused = false;
  let lastAnimationAt = 0;
  const animatedRequests = new Set();
  const controls = renderRunControls(outlet.querySelector('#run-controls'), context);
  const rerunConfig = sessionStorage.getItem('lbs-rerun-config');
  if (rerunConfig) {
    try {
      const config = JSON.parse(rerunConfig);
      controls.restore(config);
      controls.message('Configuration restored from run history.');
    } finally {
      sessionStorage.removeItem('lbs-rerun-config');
    }
  }
  renderServerRows(outlet.querySelector('#server-rows'), servers);
  let topology = createTopologyView(outlet.querySelector('#topology'), servers);
  const inspector = renderDecisionInspector(outlet.querySelector('#decision-inspector'));
  const liveSummary = createLiveSummary(outlet.querySelector('#live-summary'), servers);
  const eventLog = createEventLog(outlet.querySelector('#event-log'));
  const responseChart = createResponseTimeChart(outlet.querySelector('#response-chart'));
  const serverActiveChart = createServerActiveChart(outlet.querySelector('#server-active-chart'), servers);
  const serverCompletedChart = createServerCompletedChart(outlet.querySelector('#server-completed-chart'), servers);
  const throughputChart = createThroughputChart(outlet.querySelector('#throughput-chart'));
  let distributionChart = createDistributionChart(outlet.querySelector('#distribution-chart'), servers);
  const systemLoadChart = createSystemLoadChart(outlet.querySelector('#system-load-chart'));

  function setMetric(label, value) {
    const element = outlet.querySelector(`[data-metric="${label}"]`);
    if (element) element.textContent = value;
  }

  function addServerControls() {
    outlet.querySelectorAll('[data-server-row]').forEach((row) => {
      if (row.querySelector('.server-actions')) return;
      const actions = document.createElement('div');
      actions.className = 'server-actions';
      actions.innerHTML = `<button class="text-action" data-fail="${row.dataset.serverRow}">${icon('serverOff')} Fail</button><button class="text-action" data-recover="${row.dataset.serverRow}">${icon('recover')} Recover</button>`;
      row.append(actions);
    });
  }
  addServerControls();

  function resetRun(nextServers = context.servers) {
    servers = normalizeServers(nextServers);
    renderServerRows(outlet.querySelector('#server-rows'), servers);
    addServerControls();
    topology.destroy();
    topology = createTopologyView(outlet.querySelector('#topology'), servers);
    liveSummary.reset(servers);
    eventLog.clear();
    animatedRequests.clear();
    lastAnimationAt = 0;
    responseChart.reset();
    throughputChart.reset();
    distributionChart.destroy();
    distributionChart = createDistributionChart(outlet.querySelector('#distribution-chart'), servers);
    systemLoadChart.reset();
    serverActiveChart.reset(servers);
    serverCompletedChart.reset(servers);
    ['Completed', 'Active'].forEach((label) => setMetric(label, '0'));
    setMetric('Median latency', '0 ms');
    setMetric('Availability', '—');
  }

  function applySummary(summary) {
    if (!summary) return;
    setMetric('Completed', formatNumber(summary.completedRequests, 0));
    setMetric('Median latency', formatDuration(summary.medianResponseMs));
    setMetric('Availability', `${formatNumber(summary.availabilityPct)}%`);
  }

  function handleEvent(event) {
    if (!event) return;
    if (event.type === 'run.snapshot') {
      controls.setRunning(['pending', 'running'].includes(event.payload.status));
      applySummary(event.payload.summary);
      if (event.payload.summary) liveSummary.complete(event.payload.summary);
      return;
    }
    eventLog.push(event);
    liveSummary.recordEvent(event);
    if (event.type === 'request.arrived' && !animationPaused && performance.now() - lastAnimationAt >= 80) {
      lastAnimationAt = performance.now();
      animatedRequests.add(event.payload.requestId);
      topology.requestArrived(event.payload.requestId);
    }
    if (event.type === 'routing.decision') {
      inspector.update(event, servers);
      if (event.payload.ok && !animationPaused && animatedRequests.has(event.payload.requestId)) topology.routed(event.payload.requestId, event.payload.serverId);
      animatedRequests.delete(event.payload.requestId);
    }
    if (event.type === 'server.health_changed') {
      servers = servers.map((server) => server.id === event.payload.serverId ? { ...server, health: event.payload.health } : server);
      updateServerRows(outlet.querySelector('#server-rows'), servers);
      topology.update(servers);
    }
    if (event.type === 'metrics.sample') {
      servers = normalizeServers(event.payload.servers);
      updateServerRows(outlet.querySelector('#server-rows'), servers);
      topology.update(servers);
      responseChart.update(event.payload);
      throughputChart.update(event.payload);
      distributionChart.update(servers);
      systemLoadChart.update(event.payload);
      serverActiveChart.update(event.payload);
      serverCompletedChart.update(event.payload);
      liveSummary.update(event.payload);
      setMetric('Completed', formatNumber(event.payload.system.completedRequests, 0));
      setMetric('Active', formatNumber(event.payload.system.activeConnections, 0));
      const generated = event.payload.system.generatedRequests;
      const completed = event.payload.system.completedRequests;
      const failed = event.payload.system.failedRequests;
      if (generated) setMetric('Availability', `${formatNumber(((completed) / Math.max(1, completed + failed)) * 100)}%`);
    }
    if (event.type === 'run.completed') {
      controls.setRunning(false);
      controls.message('Run completed and saved to the local database.');
      applySummary(event.payload.summary);
      liveSummary.complete(event.payload.summary);
    }
    if (event.type === 'run.failed' || event.type === 'run.stopped') {
      controls.setRunning(false);
      liveSummary.stop(event.type === 'run.failed' ? 'Failed' : 'Stopped');
    }
  }

  controls.form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const config = controls.value();
    resetRun(config.runtimeMode === 'virtual' ? config.servers : context.servers);
    currentMode = config.runtimeMode;
    const algorithmLabel = context.algorithms.find((item) => item.key === config.algorithmKey)?.name ?? config.algorithmKey;
    topology.setAlgorithm(algorithmLabel);
    liveSummary.start({ ...config, algorithmLabel });
    controls.setRunning(true);
    controls.message('Preparing workload and local servers…');
    try {
      const response = await api.startRun(config);
      currentRunId = response.run.id;
      unsubscribeSocket?.();
      unsubscribeSocket = context.realtime.joinRun(currentRunId, handleEvent);
      controls.message(`Run ${currentRunId.slice(0, 8)} is live.`);
    } catch (error) {
      controls.setRunning(false);
      liveSummary.stop('Could not start');
      controls.message(error.message, true);
    }
  });

  controls.form.querySelector('[data-action="stop"]').addEventListener('click', async () => {
    if (!currentRunId) return;
    try { await api.stopRun(currentRunId); controls.setRunning(false); controls.message('Run stopped.'); } catch (error) { controls.message(error.message, true); }
  });

  outlet.querySelector('[data-action="pause-animation"]').addEventListener('click', (event) => {
    animationPaused = !animationPaused;
    event.currentTarget.innerHTML = `${icon(animationPaused ? 'play' : 'pause')} <span data-action-label>${animationPaused ? 'Resume animation' : 'Pause animation'}</span>`;
  });

  outlet.querySelector('#server-rows').addEventListener('click', async (event) => {
    const actionButton = event.target.closest('button[data-fail], button[data-recover]');
    const serverId = actionButton?.dataset.fail ?? actionButton?.dataset.recover;
    if (!serverId || !currentRunId) return;
    if (currentMode !== 'http') return controls.message('Manual process failure is available in HTTP mode.', true);
    const action = actionButton.dataset.fail ? 'stop' : 'restart';
    if (!confirm(`${action === 'stop' ? 'Stop' : 'Restart'} ${serverId} for this local demonstration?`)) return;
    try {
      if (actionButton.dataset.fail) await api.failServer(currentRunId, serverId);
      else await api.recoverServer(currentRunId, serverId);
      controls.message(`${serverId} ${actionButton.dataset.fail ? 'stopped' : 'restarted'}.`);
    } catch (error) { controls.message(error.message, true); }
  });

  return () => {
    unsubscribeSocket?.();
    unsubscribeConnection?.();
    responseChart.destroy();
    throughputChart.destroy();
    distributionChart.destroy();
    systemLoadChart.destroy();
    serverActiveChart.destroy();
    serverCompletedChart.destroy();
    topology.destroy();
  };
}
