import { escapeHtml } from '../../app/dom/dom.js';

const additionalNames = ['Delta', 'Ember', 'Fjord'];
export const DEFAULT_SIMULATION_CAPACITY = 2;

export function prepareConfigurableServers(inputServers, maximum = 6) {
  const servers = inputServers.map((server, index) => ({
    ...server,
    capacity: Number(server.capacity ?? DEFAULT_SIMULATION_CAPACITY),
    weight: index + 1,
    port: Number(server.port),
  }));
  const highestPort = Math.max(4100, ...servers.map((server) => Number(server.port) || 0));
  while (servers.length < maximum) {
    const index = servers.length;
    servers.push({
      id: `server-${index + 1}`,
      name: additionalNames[index - inputServers.length] ?? `Server ${index + 1}`,
      host: '127.0.0.1',
      port: highestPort + index - inputServers.length + 1,
      capacity: DEFAULT_SIMULATION_CAPACITY,
      weight: index + 1,
      enabled: true,
    });
  }
  return servers.slice(0, maximum);
}

export function serverConfigMarkup(servers, { initialCount = 3, description = 'Virtual mode only.' } = {}) {
  return `<details class="server-config">
    <summary>Server pool configuration</summary>
    <p>${escapeHtml(description)}</p>
    <label>Server count<select name="serverCount">${servers.map((server, index) => index + 1).filter((count) => count >= 2).map((count) => `<option value="${count}" ${count === initialCount ? 'selected' : ''}>${count} servers</option>`).join('')}</select></label>
    ${servers.map((server) => `<fieldset data-config-server="${escapeHtml(server.id)}"><legend>${escapeHtml(server.name)}</legend><input type="hidden" name="serverName-${escapeHtml(server.id)}" value="${escapeHtml(server.name)}"><input type="hidden" name="serverHost-${escapeHtml(server.id)}" value="${escapeHtml(server.host)}"><input type="hidden" name="serverPort-${escapeHtml(server.id)}" value="${escapeHtml(server.port)}"><label>Capacity<input name="serverCapacity-${escapeHtml(server.id)}" type="number" value="${escapeHtml(server.capacity)}" min="1" max="100"></label><label>Weight<input name="serverWeight-${escapeHtml(server.id)}" type="number" value="${escapeHtml(server.weight)}" min="0.1" max="100" step="0.1"></label></fieldset>`).join('')}
  </details>`;
}

export function bindServerConfig(form, servers) {
  const countField = form.elements.serverCount;

  function sync() {
    const count = Number(countField.value);
    form.querySelectorAll('[data-config-server]').forEach((fieldset, index) => { fieldset.hidden = index >= count; });
  }

  countField.addEventListener('change', sync);
  sync();

  return {
    read() {
      const data = new FormData(form);
      return servers.slice(0, Number(countField.value)).map((server) => ({
        id: server.id,
        name: data.get(`serverName-${server.id}`),
        host: data.get(`serverHost-${server.id}`),
        port: Number(data.get(`serverPort-${server.id}`)),
        capacity: Number(data.get(`serverCapacity-${server.id}`)),
        weight: Number(data.get(`serverWeight-${server.id}`)),
        enabled: true,
      }));
    },
    restore(restoredServers = []) {
      if (restoredServers.length) countField.value = String(Math.min(servers.length, Math.max(2, restoredServers.length)));
      for (const server of restoredServers) {
        const capacity = form.elements[`serverCapacity-${server.id}`];
        const weight = form.elements[`serverWeight-${server.id}`];
        if (capacity) capacity.value = server.capacity;
        if (weight) weight.value = server.weight;
      }
      sync();
    },
  };
}
