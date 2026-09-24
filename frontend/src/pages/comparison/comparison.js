import { api } from '../../api/api-client/api-client.js';
import { createComparisonChart } from '../../charts/comparison-chart/comparison-chart.js';
import { escapeHtml, formatDuration, formatNumber } from '../../app/dom/dom.js';
import { bindServerConfig, prepareConfigurableServers, serverConfigMarkup } from '../../components/server-config/server-config.js';
import { icon } from '../../components/icon/icon.js';

export async function renderComparison(outlet, context) {
  const configurableServers = prepareConfigurableServers(context.servers);
  outlet.innerHTML = `
    <section class="page-head"><div><span class="eyebrow">Same workload, different decisions</span><h1>Algorithm comparison</h1><p>One manifest is replayed sequentially so timing, request sizes, clients, and failure events remain identical.</p></div></section>
    <section class="comparison-layout">
      <aside class="comparison-controls">
        <div class="section-label"><span>01</span> Workload</div>
        <form id="comparison-form">
          <label>Scenario<select name="scenarioKey">${context.scenarios.map((item) => `<option value="${escapeHtml(item.key)}">${escapeHtml(item.name)}</option>`).join('')}</select></label>
          <label>Seed<input name="seed" value="comparison-class"></label>
          ${serverConfigMarkup(configurableServers, { initialCount: context.servers.length, description: 'Shared by every algorithm in this comparison.' })}
          <div class="algorithm-checks"><span>Algorithms</span>${context.algorithms.map((item, index) => `<label><input type="checkbox" name="algorithm" value="${escapeHtml(item.key)}" ${index < 4 ? 'checked' : ''}><span>${escapeHtml(item.name)}</span></label>`).join('')}</div>
          <div class="control-actions"><button class="button-primary" type="submit">${icon('chart')} Run comparison</button><button class="button-quiet" type="button" data-stop disabled>${icon('stop')} Stop</button></div>
          <p class="form-message" role="status"></p>
        </form>
      </aside>
      <div class="comparison-results">
        <div class="comparison-status"><span class="eyebrow">Progress</span><strong data-progress>Ready</strong><small data-hash>No workload created</small></div>
        <div class="comparison-chart"><canvas></canvas></div>
        <div id="comparison-table" class="comparison-table"><div class="empty-state"><strong>No comparison yet</strong><p>Select at least two algorithms and run the shared workload.</p></div></div>
      </div>
    </section>
  `;
  const chart = createComparisonChart(outlet.querySelector('canvas'));
  const form = outlet.querySelector('form');
  const serverConfigBinding = bindServerConfig(form, configurableServers);
  let timer;
  let unsubscribe;
  let currentComparisonId;

  function renderResult(summary) {
    const results = summary.results ?? [];
    chart.update(results);
    outlet.querySelector('#comparison-table').innerHTML = `
      <table><thead><tr><th>Algorithm</th><th>Median</th><th>p95</th><th>p95 queue</th><th>Throughput</th><th>Error rate</th><th>Availability</th><th>Raw imbalance</th><th>Capacity imbalance</th><th>Affinity</th></tr></thead>
      <tbody>${results.map((item) => `<tr><th>${escapeHtml(context.algorithms.find((algorithm) => algorithm.key === item.algorithmKey)?.name ?? item.algorithmKey)}<small>${escapeHtml(item.explanation)}</small></th><td>${formatDuration(item.summary.medianResponseMs)}</td><td>${formatDuration(item.summary.p95ResponseMs)}</td><td>${formatDuration(item.summary.p95QueueWaitMs)}</td><td>${formatNumber(item.summary.throughputRps)} r/s</td><td>${formatNumber(item.summary.errorRatePct)}%</td><td>${formatNumber(item.summary.availabilityPct)}%</td><td>${formatNumber(item.summary.imbalanceCoefficient, 3)}</td><td>${formatNumber(item.summary.capacityNormalizedImbalanceCoefficient, 3)}</td><td>${formatNumber(item.summary.affinityRatePct)}%</td></tr>`).join('')}</tbody></table>
      <p class="evidence-note">The first ${formatDuration(summary.warmupMs)} is excluded from comparison metrics. No composite winner is calculated; read latency, availability, distribution, and the scenario explanation together.</p>
    `;
    form.querySelector('.form-message').textContent = 'Comparison completed and saved to the local database.';
    form.querySelector('.form-message').classList.remove('error');
  }

  async function poll(id) {
    const response = await api.comparison(id);
    const comparison = response.comparison;
    outlet.querySelector('[data-progress]').textContent = comparison.status === 'completed' ? 'Complete' : `${comparison.completed ?? 0} / ${comparison.total ?? '…'} algorithms`;
    if (comparison.summary_json) renderResult(comparison.summary_json);
    if (comparison.summary) renderResult(comparison.summary);
    if (comparison.status === 'running') timer = setTimeout(() => poll(id).catch(showError), 350);
    else {
      form.querySelector('[type="submit"]').disabled = false;
      form.querySelector('[data-stop]').disabled = true;
      if (comparison.status === 'stopped') form.querySelector('.form-message').textContent = 'Comparison stopped cleanly between algorithm runs.';
    }
  }

  function showError(error) {
    form.querySelector('.form-message').textContent = error.message;
    form.querySelector('.form-message').classList.add('error');
    form.querySelector('[type="submit"]').disabled = false;
    form.querySelector('[data-stop]').disabled = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const algorithmKeys = data.getAll('algorithm');
    if (algorithmKeys.length < 2) return showError(new Error('Choose at least two algorithms.'));
    form.querySelector('[type="submit"]').disabled = true;
    form.querySelector('[data-stop]').disabled = false;
    form.querySelector('.form-message').textContent = 'Creating one shared workload…';
    try {
      const servers = serverConfigBinding.read();
      const response = await api.startComparison({ scenarioKey: data.get('scenarioKey'), seed: data.get('seed'), algorithmKeys, servers, runtimeMode: 'virtual', durationMs: 8000, requestRate: 8 });
      const { id, workloadHash } = response.comparison;
      currentComparisonId = id;
      outlet.querySelector('[data-hash]').textContent = `Manifest ${workloadHash.slice(0, 16)}…`;
      unsubscribe?.();
      unsubscribe = context.realtime.joinComparison(id, (progress) => {
        outlet.querySelector('[data-progress]').textContent = progress.status === 'completed' ? 'Complete' : `${progress.completed ?? 0} / ${progress.total ?? algorithmKeys.length} algorithms`;
        if (progress.summary) renderResult(progress.summary);
      });
      poll(id).catch(showError);
    } catch (error) { showError(error); }
  });

  form.querySelector('[data-stop]').addEventListener('click', async () => {
    if (!currentComparisonId) return;
    try {
      await api.stopComparison(currentComparisonId);
      form.querySelector('.form-message').textContent = 'Stopping after the current algorithm…';
      form.querySelector('[data-stop]').disabled = true;
    } catch (error) { showError(error); }
  });

  return () => { clearTimeout(timer); unsubscribe?.(); chart.destroy(); };
}
