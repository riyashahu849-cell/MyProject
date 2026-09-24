import { pathToFileURL } from 'node:url';
import { readConfig } from '../../../backend/config/validate-config.js';
import { createHealthChecker } from '../health-checker/health-checker.js';
import { createLocalGateway } from './local-gateway.js';

export async function startLocalGateway({ host = '127.0.0.1', port = 4000, serverConfigs, healthChecker } = {}) {
  if (host !== '127.0.0.1') throw new Error('Gateway must bind to 127.0.0.1.');
  if (!Array.isArray(serverConfigs) || !serverConfigs.length || serverConfigs.some((server) => server.host !== '127.0.0.1')) throw new Error('Gateway workers must all use 127.0.0.1.');
  const checker = healthChecker ?? createHealthChecker(serverConfigs);
  checker.start();
  const app = createLocalGateway({ healthChecker: checker });
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(port, host, () => resolve(listener));
    listener.once('error', reject);
  });
  const actualPort = server.address().port;
  console.log(`LBS gateway ready at http://${host}:${actualPort}`);
  return {
    app,
    server,
    healthChecker: checker,
    port: actualPort,
    async close() {
      checker.stop();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = readConfig();
  const serverConfigs = config.workerPorts.map((port, index) => ({ id: `server-${index + 1}`, name: `Server ${index + 1}`, host: config.host, port, capacity: 2, weight: index + 1 }));
  await startLocalGateway({ host: config.host, port: config.gatewayPort, serverConfigs });
}
