import { api } from '../../api/api-client/api-client.js';
import { escapeHtml, formatDuration, formatNumber } from '../../app/dom/dom.js';
import { icon } from '../../components/icon/icon.js';

export async function renderRunHistory(outlet) {
  outlet.innerHTML = `<section class="page-head"><div><span class="eyebrow">Local database records</span><h1>Run history</h1><p>Reopen a completed experiment, restore its configuration, or export the local result.</p></div><div class="history-tools"><label>Filter runs<input type="search" data-history-filter placeholder="algorithm, scenario, seed"></label><button class="button-quiet" data-refresh>${icon('refresh')} Refresh</button></div></section><section id="history-detail" class="history-detail" hidden></section><section id="history-list" class="history-list"><div class="loading-line">Loading local runs…</div></section>`;
  const list = outlet.querySelector('#history-list');
  let currentRuns = [];
  const pageSize = 20;
  let offset = 0;

  function applyFilter() {
    const query = outlet.querySelector('[data-history-filter]').value.trim().toLowerCase();
    list.querySelectorAll('.history-row').forEach((row) => { row.hidden = Boolean(query) && !row.textContent.toLowerCase().includes(query); });
  }

  async function load() {
    try {
      const { runs } = await api.runs({ limit: pageSize, offset });
      currentRuns = runs;
      if (!runs.length && offset > 0) {
        offset = Math.max(0, offset - pageSize);
        return load();
      }
      if (!runs.length) { list.innerHTML = '<div class="empty-state"><strong>No saved runs</strong><p>Completed simulations will appear here.</p></div>'; return; }
      list.innerHTML = `
        <div class="history-heading"><span>Run</span><span>Scenario</span><span>Result</span><span>Created</span><span></span></div>
        ${runs.map((run) => `<article class="history-row" data-run="${escapeHtml(run.id)}"><div><strong>${escapeHtml(run.algorithmKey)}</strong><small>${escapeHtml(run.id.slice(0, 8))} · ${escapeHtml(run.runtimeMode)}</small></div><div>${escapeHtml(run.scenarioKey)}<small>seed ${escapeHtml(run.seed)}</small></div><div>${run.summary ? `${formatDuration(run.summary.medianResponseMs)} median<small>${formatNumber(run.summary.availabilityPct)}% available</small>` : escapeHtml(run.status)}</div><time>${new Date(run.createdAt).toLocaleString()}</time><div class="row-actions"><button data-detail="${run.id}">${icon('eye')} Details</button><button data-rerun="${run.id}">${icon('rerun')} Rerun</button><a href="/api/runs/${run.id}/export?format=json">${icon('code')} JSON</a><a href="/api/runs/${run.id}/export?format=csv">${icon('file')} CSV</a><button class="icon-action" data-delete="${run.id}" aria-label="Delete run">${icon('trash')}</button></div></article>`).join('')}
        <nav class="history-pagination" aria-label="Run history pages"><button data-page="previous" ${offset === 0 ? 'disabled' : ''}>${icon('chevronLeft')} Previous</button><span>Runs ${offset + 1}–${offset + runs.length}</span><button data-page="next" ${runs.length < pageSize ? 'disabled' : ''}>Next ${icon('chevronRight')}</button></nav>
      `;
      applyFilter();
    } catch (error) { list.innerHTML = `<div class="empty-state error"><strong>History unavailable</strong><p>${escapeHtml(error.message)}</p></div>`; }
  }
  outlet.querySelector('[data-refresh]').addEventListener('click', load);
  outlet.querySelector('[data-history-filter]').addEventListener('input', applyFilter);
  list.addEventListener('click', async (event) => {
    const actionTarget = event.target.closest('[data-page], [data-detail], [data-rerun], [data-delete]');
    if (!actionTarget) return;
    if (actionTarget.dataset.page) {
      offset = actionTarget.dataset.page === 'next' ? offset + pageSize : Math.max(0, offset - pageSize);
      await load();
      return;
    }
    const detailId = actionTarget.dataset.detail;
    if (detailId) {
      const run = currentRuns.find((item) => item.id === detailId);
      const detail = outlet.querySelector('#history-detail');
      detail.hidden = false;
      detail.innerHTML = `<div><span class="eyebrow">Saved result · ${escapeHtml(run.id.slice(0, 8))}</span><h2>${escapeHtml(run.algorithmKey)} on ${escapeHtml(run.scenarioKey)}</h2><p>Seed ${escapeHtml(run.seed)} · ${escapeHtml(run.runtimeMode)} mode · manifest ${escapeHtml(run.manifestHash.slice(0, 16))}…</p></div><dl><div><dt>Completed</dt><dd>${formatNumber(run.summary?.completedRequests, 0)}</dd></div><div><dt>Median</dt><dd>${formatDuration(run.summary?.medianResponseMs)}</dd></div><div><dt>p95</dt><dd>${formatDuration(run.summary?.p95ResponseMs)}</dd></div><div><dt>Availability</dt><dd>${formatNumber(run.summary?.availabilityPct)}%</dd></div><div><dt>Affinity</dt><dd>${formatNumber(run.summary?.affinityRatePct)}%</dd></div></dl><button class="button-quiet" data-close-detail>${icon('close')} Close</button>`;
      detail.querySelector('[data-close-detail]').addEventListener('click', () => { detail.hidden = true; });
      detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const rerunId = actionTarget.dataset.rerun;
    if (rerunId) {
      const run = currentRuns.find((item) => item.id === rerunId);
      if (run) {
        sessionStorage.setItem('lbs-rerun-config', JSON.stringify(run.config));
        location.hash = '#/live';
      }
      return;
    }
    const id = actionTarget.dataset.delete;
    if (!id || !confirm('Delete this local run and its samples?')) return;
    try { await api.deleteRun(id); await load(); } catch (error) { alert(error.message); }
  });
  await load();
}
