import { escapeHtml } from '../../app/dom/dom.js';
import { icon } from '../../components/icon/icon.js';

export async function renderHome(outlet, context) {
  outlet.innerHTML = `
    <section class="page-head learning-head"><div><span class="eyebrow">Algorithm guide</span><h1>Six ways to choose a server</h1><p>The correct choice depends on what changes: request duration, server capacity, measured latency, health, or client affinity.</p></div><a class="button-primary" href="#/live">${icon('play')} Open live lab</a></section>
    <section class="algorithm-list">${context.algorithms.map((algorithm, index) => `
      <article><span class="algorithm-number">0${index + 1}</span><div><h2>${escapeHtml(algorithm.name)}</h2><p>${escapeHtml(algorithm.rule)}</p><small>Example · ${escapeHtml(algorithm.example)}</small></div><dl><div><dt>Useful when</dt><dd>${escapeHtml(algorithm.strengths)}</dd></div><div><dt>Watch for</dt><dd>${escapeHtml(algorithm.weakness)}</dd></div><div><dt>Try it in</dt><dd>${escapeHtml(context.scenarios.find((scenario) => scenario.key === algorithm.idealScenario)?.name ?? algorithm.idealScenario)}</dd></div></dl></article>
    `).join('')}</section>
  `;
}
