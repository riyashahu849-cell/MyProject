import { escapeHtml } from '../../app/dom/dom.js';
import { createAlgorithmCurveChart, curveDefinitions } from '../../charts/algorithm-curve-chart/algorithm-curve-chart.js';
import { icon } from '../../components/icon/icon.js';

const scenarioNotes = Object.freeze({
  steady: { changes: 'Requests arrive at a fixed rate and the default servers are equal.', watch: 'Parallel assignment curves, small queues, and similar latency.', useful: 'Round Robin is the simplest reference; Random shows natural short-run noise.' },
  burst: { changes: 'A calm arrival rate becomes a short spike before returning to normal.', watch: 'Queue growth during the spike and how quickly each policy drains it.', useful: 'Least Connections can avoid adding work to an already busy server.' },
  'unequal-capacity': { changes: 'Servers can process different numbers of requests at the same time.', watch: 'Capacity-normalized imbalance, not only equal request counts.', useful: 'Weighted Round Robin represents known capacity directly.' },
  'variable-duration': { changes: 'Short and long requests are mixed in one deterministic manifest.', watch: 'Queue wait and p95 response time when long jobs overlap.', useful: 'Least Connections reacts to in-flight work better than equal turns.' },
  'slow-server': { changes: 'One server temporarily takes about four times longer to complete work.', watch: 'The latency score rise and whether new work moves away from the slow server.', useful: 'Least Response Time learns from completion feedback.' },
  'failure-recovery': { changes: 'One worker becomes unhealthy and later returns.', watch: 'Health events, the eligible-server set, retry attempts, and availability.', useful: 'Every algorithm shares the same health filter; the routing rule is secondary.' },
  'sticky-clients': { changes: 'A small set of clients sends repeated requests.', watch: 'Affinity rate versus raw request imbalance.', useful: 'IP Hash keeps a client on one server while membership remains stable.' },
});

const modeRows = [
  ['Deterministic simulation', 'Virtual event clock', 'Exact manifest service time', 'Fair algorithm comparisons, repeatable lectures and fast 15-minute experiments', 'Does not represent operating-system or network overhead'],
  ['Measured localhost HTTP', 'Real wall clock on 127.0.0.1', 'Observed gateway → worker round trip', 'Architecture, worker processes, health probes, retry and manual fail/recover', 'Machine-specific; playback speed and local load affect measurements'],
];

export async function renderAbout(outlet, context) {
  outlet.innerHTML = `
    <section class="page-head about-head">
      <div><span class="eyebrow">About the project</span><h1>How this lab explains load balancing</h1><p>A local teaching system that makes every routing choice, queue, response, and health transition visible without claiming production-scale performance.</p></div>
      <label class="guide-toggle"><span>${icon('chart')}<span><strong>Detailed guide</strong><small data-toggle-state>Hidden</small></span></span><input type="checkbox" role="switch" aria-label="Show algorithm curves, scenario meanings, and mode details"><i aria-hidden="true"></i></label>
    </section>
    <section class="about-foundation">
      <div><span class="section-label"><span>01</span> Purpose</span><h2>One workload. Visible decisions.</h2><p>The lab separates the workload from the routing policy. That makes it possible to replay identical requests and explain why two algorithms produce different queues, latency, distribution, or affinity.</p></div>
      <ol class="architecture-path" aria-label="Local request path"><li><span>01</span><strong>Traffic</strong><small>seeded client requests</small></li><li><span>02</span><strong>Balancer</strong><small>eligible filter + algorithm</small></li><li><span>03</span><strong>Workers</strong><small>capacity, queues and health</small></li><li><span>04</span><strong>Evidence</strong><small>charts + local database history</small></li></ol>
    </section>
    <section class="about-section-head"><div><span class="section-label"><span>02</span> Algorithm atlas</span><h2>Six routing rules, six different signals</h2></div><p>Each algorithm answers the same question—“which healthy server receives this request?”—using different information.</p></section>
    <section class="about-algorithms">
      ${context.algorithms.map((algorithm, index) => {
        const scenario = context.scenarios.find((item) => item.key === algorithm.idealScenario);
        const curve = curveDefinitions[algorithm.key];
        return `<article class="about-algorithm">
          <header><span class="algorithm-number">0${index + 1}</span><div><h3>${escapeHtml(algorithm.name)}</h3><p>${escapeHtml(algorithm.rule)}</p></div></header>
          <dl><div><dt>Signal used</dt><dd>${escapeHtml(signalFor(algorithm.key))}</dd></div><div><dt>Useful when</dt><dd>${escapeHtml(algorithm.strengths)}</dd></div><div><dt>Trade-off</dt><dd>${escapeHtml(algorithm.weakness)}</dd></div><div><dt>Best teaching scenario</dt><dd>${escapeHtml(scenario?.name ?? algorithm.idealScenario)}</dd></div></dl>
          <div class="algorithm-curve" data-advanced hidden>
            <div><span class="eyebrow">Illustrative curve · not benchmark data</span><h4>${escapeHtml(curve.title)}</h4><p>${escapeHtml(curve.reading)}</p></div>
            <div class="algorithm-curve-frame"><canvas data-algorithm-curve="${escapeHtml(algorithm.key)}" aria-label="${escapeHtml(algorithm.name)} teaching curve" role="img"></canvas></div>
          </div>
        </article>`;
      }).join('')}
    </section>
    <section class="about-section-head" data-advanced hidden><div><span class="section-label"><span>03</span> Scenario reference</span><h2>What each workload changes</h2></div><p>Choose a scenario to isolate one behavior. A result only applies to that scenario, seed, configuration, and mode.</p></section>
    <section class="scenario-reference" data-advanced hidden>
      ${context.scenarios.map((scenario, index) => {
        const note = scenarioNotes[scenario.key];
        return `<article><span>0${index + 1}</span><div><h3>${escapeHtml(scenario.name)}</h3><p>${escapeHtml(scenario.description)}</p></div><dl><div><dt>What changes</dt><dd>${escapeHtml(note.changes)}</dd></div><div><dt>What to watch</dt><dd>${escapeHtml(note.watch)}</dd></div><div><dt>Useful lesson</dt><dd>${escapeHtml(note.useful)}</dd></div></dl></article>`;
      }).join('')}
    </section>
    <section class="about-section-head" data-advanced hidden><div><span class="section-label"><span>04</span> Runtime modes</span><h2>Repeatable evidence versus real local routing</h2></div><p>The two modes answer different questions and should not be mixed in one performance claim.</p></section>
    <section class="mode-reference" data-advanced hidden>
      <table><thead><tr><th>Mode</th><th>Clock</th><th>Timing source</th><th>Use it for</th><th>Important limit</th></tr></thead><tbody>${modeRows.map((row) => `<tr>${row.map((cell, index) => `<${index === 0 ? 'th' : 'td'}>${escapeHtml(cell)}</${index === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="mode-note">${icon('about')}<p><strong>Rule of interpretation</strong> Use deterministic mode to compare algorithms. Use HTTP mode to demonstrate the actual local gateway, workers, health checks, and failover.</p></div>
    </section>
  `;

  const toggle = outlet.querySelector('.guide-toggle input');
  const toggleState = outlet.querySelector('[data-toggle-state]');
  let charts = [];

  function destroyCharts() {
    charts.forEach((chart) => chart.destroy());
    charts = [];
  }

  function createCharts() {
    destroyCharts();
    charts = [...outlet.querySelectorAll('[data-algorithm-curve]')].map((canvas) => createAlgorithmCurveChart(canvas, canvas.dataset.algorithmCurve));
  }

  function syncAdvanced() {
    const expanded = toggle.checked;
    sessionStorage.setItem('lbs-about-detailed', String(expanded));
    toggleState.textContent = expanded ? 'Shown' : 'Hidden';
    outlet.querySelectorAll('[data-advanced]').forEach((element) => { element.hidden = !expanded; });
    if (expanded) requestAnimationFrame(createCharts);
    else destroyCharts();
  }

  toggle.checked = sessionStorage.getItem('lbs-about-detailed') === 'true';
  toggle.addEventListener('change', syncAdvanced);
  syncAdvanced();
  return () => destroyCharts();
}

function signalFor(key) {
  return ({
    'round-robin': 'Position in a rotating server list',
    'weighted-round-robin': 'Configured positive server weight',
    'least-connections': 'Current active request count',
    'least-response-time': 'Rolling response estimate plus active-load penalty',
    'ip-hash': 'Stable hash of the client key',
    random: 'Injected seeded random draw',
  })[key] ?? 'Current server state';
}
