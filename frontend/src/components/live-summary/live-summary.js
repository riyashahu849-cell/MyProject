import { escapeHtml, formatDuration, formatNumber } from '../../app/dom/dom.js';
import { serverColor } from '../server-visual/server-visual.js';

function coefficientOfVariation(values) {
  if (!values.length) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (!mean) return 0;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

export function calculateLiveSummary(sample, peaks = { active: 0, queued: 0 }) {
  const system = sample?.system ?? {};
  const servers = sample?.servers ?? [];
  const completed = Number(system.completedRequests ?? 0);
  const failed = Number(system.failedRequests ?? 0);
  const generated = Number(system.generatedRequests ?? 0);
  const finalized = Number(system.finalizedRequests ?? completed + failed);
  const active = Number(system.activeConnections ?? 0);
  const queued = Number(system.queueDepth ?? 0);
  const elapsedSeconds = Math.max(0.001, Number(sample?.simulationTimeMs ?? 0) / 1000);
  const completedCounts = servers.map((server) => Number(server.completedCount ?? 0));
  const weightedResponseTotal = servers.reduce((sum, server) => sum + (Number(server.averageResponseMs ?? 0) * Number(server.completedCount ?? 0)), 0);
  const leader = [...servers].sort((left, right) => Number(right.completedCount ?? 0) - Number(left.completedCount ?? 0))[0];

  return {
    completed,
    failed,
    generated,
    finalized,
    active,
    queued,
    progressPct: generated ? (finalized / generated) * 100 : 0,
    successPct: finalized ? (completed / finalized) * 100 : 100,
    throughputRps: completed / elapsedSeconds,
    averageResponseMs: completed ? weightedResponseTotal / completed : 0,
    peakActive: Math.max(Number(peaks.active ?? 0), active),
    peakQueued: Math.max(Number(peaks.queued ?? 0), queued),
    imbalance: coefficientOfVariation(completedCounts),
    leaderName: leader?.name ?? leader?.id ?? '—',
    leaderCount: Number(leader?.completedCount ?? 0),
  };
}

export function createLiveSummary(root, initialServers = []) {
  let retries = 0;
  let peaks = { active: 0, queued: 0 };

  root.innerHTML = `
    <div class="live-summary-status"><span data-summary-state="ready"><i></i><strong data-summary-status>Ready</strong></span><small>sample by sample</small></div>
    <div class="summary-progress"><div><span>Finalized</span><strong data-summary-progress-label>0 / 0</strong></div><progress data-summary-progress max="100" value="0"></progress></div>
    <dl class="live-summary-grid">
      <div><dt>Success rate</dt><dd data-summary-field="success">—</dd></div>
      <div><dt>Throughput</dt><dd data-summary-field="throughput">0 rps</dd></div>
      <div><dt>Avg response</dt><dd data-summary-field="latency">0 ms</dd></div>
      <div><dt>Peak load</dt><dd data-summary-field="peak">0 active</dd></div>
      <div><dt>Distribution</dt><dd data-summary-field="distribution">Waiting</dd></div>
      <div><dt>Retries</dt><dd data-summary-field="retries">0</dd></div>
    </dl>
    <div class="summary-server-totals">
      <div><span>Requests served by server</span><small>live total</small></div>
      <ol data-summary-servers aria-label="Requests served by each server"></ol>
    </div>
    <p class="summary-final-note" data-summary-note>Start a run to build the final summary.</p>
  `;

  function setStatus(label, state) {
    root.querySelector('[data-summary-status]').textContent = label;
    root.querySelector('[data-summary-state]').dataset.summaryState = state;
  }

  function setField(field, value) {
    root.querySelector(`[data-summary-field="${field}"]`).textContent = value;
  }

  function renderServerTotals(servers = []) {
    const maxCompleted = Math.max(1, ...servers.map((server) => Number(server.completedCount ?? 0)));
    root.querySelector('[data-summary-servers]').innerHTML = servers.map((server, index) => {
      const completed = Number(server.completedCount ?? 0);
      return `<li data-summary-server="${escapeHtml(server.id)}" style="--server-color:${serverColor(index)}"><span><i></i>${escapeHtml(server.name ?? server.id)}</span><span class="summary-server-bar"><i style="width:${(completed / maxCompleted) * 100}%"></i></span><strong>${formatNumber(completed, 0)}</strong></li>`;
    }).join('');
  }

  function renderLive(sample) {
    const summary = calculateLiveSummary(sample, peaks);
    peaks = { active: summary.peakActive, queued: summary.peakQueued };
    root.querySelector('[data-summary-progress]').value = Math.min(100, summary.progressPct);
    root.querySelector('[data-summary-progress-label]').textContent = `${formatNumber(summary.finalized, 0)} / ${formatNumber(summary.generated, 0)}`;
    setField('success', `${formatNumber(summary.successPct)}%`);
    setField('throughput', `${formatNumber(summary.throughputRps)} rps`);
    setField('latency', formatDuration(summary.averageResponseMs));
    setField('peak', `${formatNumber(summary.peakActive, 0)} active · ${formatNumber(summary.peakQueued, 0)} queued`);
    setField('distribution', summary.completed ? `${summary.leaderName} leads · ${formatNumber(summary.imbalance, 2)} CV` : 'Waiting');
    setField('retries', formatNumber(retries, 0));
    renderServerTotals(sample.servers);
    return summary;
  }

  renderServerTotals(initialServers);

  return {
    reset(servers = initialServers) {
      retries = 0;
      peaks = { active: 0, queued: 0 };
      setStatus('Ready', 'ready');
      root.querySelector('[data-summary-progress]').value = 0;
      root.querySelector('[data-summary-progress-label]').textContent = '0 / 0';
      setField('success', '—');
      setField('throughput', '0 rps');
      setField('latency', '0 ms');
      setField('peak', '0 active');
      setField('distribution', 'Waiting');
      setField('retries', '0');
      renderServerTotals(servers);
      root.querySelector('[data-summary-note]').textContent = 'Start a run to build the final summary.';
    },
    start(config = {}) {
      setStatus('Running', 'running');
      root.querySelector('[data-summary-note]').textContent = `${config.algorithmLabel ?? config.algorithmKey ?? 'Algorithm'} · final metrics settle after in-flight work finishes.`;
    },
    recordEvent(event) {
      if (event?.type === 'request.retried') {
        retries += 1;
        setField('retries', formatNumber(retries, 0));
      }
    },
    update(sample) {
      setStatus('Running', 'running');
      renderLive(sample);
    },
    complete(summary) {
      if (!summary) return;
      setStatus('Final', 'complete');
      root.querySelector('[data-summary-progress]').value = 100;
      root.querySelector('[data-summary-progress-label]').textContent = `${formatNumber(summary.completedRequests + summary.failedRequests, 0)} / ${formatNumber(summary.generatedRequests, 0)}`;
      setField('success', `${formatNumber(summary.availabilityPct)}%`);
      setField('throughput', `${formatNumber(summary.throughputRps)} rps`);
      setField('latency', formatDuration(summary.meanResponseMs));
      setField('distribution', `${formatNumber(summary.imbalanceCoefficient, 2)} CV`);
      setField('retries', formatNumber(summary.retries, 0));
      renderServerTotals(summary.perServer ?? []);
      root.querySelector('[data-summary-note]').textContent = `Median ${formatDuration(summary.medianResponseMs)} · p95 ${formatDuration(summary.p95ResponseMs)} · queue p95 ${formatDuration(summary.p95QueueWaitMs)}`;
    },
    stop(label = 'Stopped') {
      setStatus(label, 'stopped');
      root.querySelector('[data-summary-note]').textContent = 'The values above reflect the last received sample.';
    },
  };
}

export { coefficientOfVariation };
