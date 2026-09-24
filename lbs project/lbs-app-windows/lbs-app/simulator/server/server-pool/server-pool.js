import { createVirtualServer } from '../virtual-server/virtual-server.js';

export function createServerPool(serverConfigs) {
  const servers = new Map(serverConfigs.map((config) => [config.id, createVirtualServer(config)]));
  return {
    get(id) {
      return servers.get(id);
    },
    all() {
      return [...servers.values()];
    },
    snapshots() {
      return [...servers.values()].map((server) => server.snapshot());
    },
    hasWork() {
      return this.snapshots().some((server) => server.activeConnections > 0);
    },
  };
}

