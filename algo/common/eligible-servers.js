export function eligibleServers(servers = []) {
  return servers.filter((server) => server.enabled !== false && (server.health ?? 'healthy') === 'healthy');
}

