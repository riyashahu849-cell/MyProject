import { escapeHtml } from '../../app/dom/dom.js';
import { bindServerConfig, prepareConfigurableServers, serverConfigMarkup } from '../server-config/server-config.js';
import { icon } from '../icon/icon.js';

export function renderRunControls(root, { algorithms, scenarios, servers }) {
  const configurableServers = prepareConfigurableServers(servers);
  root.innerHTML = `
    <form class="run-form" id="run-form">
      <label>Algorithm<select name="algorithmKey">${algorithms.map((item) => `<option value="${escapeHtml(item.key)}">${escapeHtml(item.name)}</option>`).join('')}</select></label>
      <label>Scenario<select name="scenarioKey">${scenarios.map((item) => `<option value="${escapeHtml(item.key)}">${escapeHtml(item.name)}</option>`).join('')}</select></label>
      <label>Mode<select name="runtimeMode"><option value="virtual">Deterministic simulation</option><option value="http">Measured localhost HTTP</option></select></label>
      <label>Seed<input name="seed" value="class-demo" maxlength="40"></label>
      <div class="control-pair">
        <label>Requests / sec<input name="requestRate" type="number" value="6" min="0.5" max="50" step="0.5"></label>
        <label>Duration<input name="durationMs" type="number" value="8000" min="1000" max="900000" step="1000"><small>milliseconds · up to 15 minutes</small></label>
      </div>
      ${serverConfigMarkup(configurableServers, { initialCount: servers.length, description: 'Capacity 2 per server is the teaching baseline: enough parallel work to show concurrency while bursts and long requests can still form queues. Unequal capacity changes the first three servers to 1, 2, and 3.' })}
      <label>Playback speed<input name="playbackSpeed" type="range" value="4" min="0.5" max="20" step="0.5"><output>4x</output></label>
      <div class="control-actions">
        <button class="button-primary" type="submit">${icon('play')} Start run</button>
        <button class="button-quiet" type="button" data-action="stop" disabled>${icon('stop')} Stop</button>
      </div>
      <p class="form-message" role="status"></p>
    </form>
  `;
  const form = root.querySelector('form');
  const range = form.elements.playbackSpeed;
  const mode = form.elements.runtimeMode;
  const scenario = form.elements.scenarioKey;
  const serverConfig = form.querySelector('.server-config');
  const serverConfigBinding = bindServerConfig(form, configurableServers);
  function syncMode() {
    serverConfig.hidden = mode.value === 'http';
  }
  range.addEventListener('input', () => { range.nextElementSibling.textContent = `${range.value}x`; });
  scenario.addEventListener('change', () => {
    const defaults = scenarios.find((item) => item.key === scenario.value)?.defaults;
    if (!defaults) return;
    form.elements.requestRate.value = defaults.requestRate;
    form.elements.durationMs.value = defaults.durationMs;
  });
  mode.addEventListener('change', syncMode);
  syncMode();
  return {
    form,
    restore(config) {
      for (const [name, value] of Object.entries(config)) {
        const field = form.elements[name];
        if (field && !Array.isArray(value) && value !== undefined && value !== null) field.value = value;
      }
      serverConfigBinding.restore(config.servers);
      range.nextElementSibling.textContent = `${range.value}x`;
      syncMode();
    },
    setRunning(running) {
      form.querySelector('[type="submit"]').disabled = running;
      form.querySelector('[data-action="stop"]').disabled = !running;
      form.querySelectorAll('input,select').forEach((field) => { field.disabled = running; });
    },
    message(text, error = false) {
      const element = form.querySelector('.form-message');
      element.textContent = text;
      element.classList.toggle('error', error);
    },
    value() {
      const data = new FormData(form);
      const value = {
        algorithmKey: data.get('algorithmKey'), scenarioKey: data.get('scenarioKey'), runtimeMode: data.get('runtimeMode'), seed: data.get('seed'),
        requestRate: Number(data.get('requestRate')), durationMs: Number(data.get('durationMs')), playbackSpeed: Number(data.get('playbackSpeed')),
      };
      if (value.runtimeMode === 'virtual') value.servers = serverConfigBinding.read();
      return value;
    },
  };
}
