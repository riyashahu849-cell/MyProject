import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createApp } from './create-app.js';
import { readConfig } from '../config/validate-config.js';
import { getDatabasePool } from '../db/client/database-pool.js';
import { runMigrations } from '../db/migration-runner/run-migrations.js';
import { createEventPublisher } from '../realtime/event-publisher/event-publisher.js';
import { createSocketServer } from '../realtime/socket-server/socket-server.js';
import { createComparisonService } from '../services/comparison-service/comparison-service.js';
import { createRunService } from '../services/run-service/run-service.js';
import { createServerService } from '../services/server-service/server-service.js';
import { startLocalGateway } from '../../simulator/gateway/local-gateway/start-gateway.js';
import { createWorkerManager } from '../../simulator/workers/worker-manager/worker-manager.js';
import { createHealthChecker } from '../../simulator/gateway/health-checker/health-checker.js';

export async function startApi({ config = readConfig(), pool = getDatabasePool() } = {}) {
  await runMigrations({ pool });
  const storedServers = await createServerService(pool).list();
  const workerConfigs = storedServers.map((server, index) => ({
    id: server.id,
    name: server.name,
    host: config.host,
    port: config.workerPorts[index] ?? server.port,
    capacity: server.capacity,
    weight: Number(server.weight),
  }));
  const workerManager = createWorkerManager(workerConfigs);
  await workerManager.startAll();
  let runService;
  const healthChecker = createHealthChecker(workerConfigs, {
    onChange: (event) => { void runService?.recordRuntimeHealthChange({ ...event, source: 'health-probe' }).catch((error) => console.error(error)); },
  });
  const gateway = await startLocalGateway({ host: config.host, port: config.gatewayPort, serverConfigs: workerConfigs, healthChecker });
  const runtimeControl = {
    managesHealthEvents: true,
    status: () => {
      const processes = new Map(workerManager.status().map((server) => [server.id, server]));
      return healthChecker.snapshots().map((server) => ({ ...server, ...(processes.get(server.id) ?? {}) }));
    },
    async fail(id) {
      const failed = await workerManager.fail(id);
      if (failed) healthChecker.markUnhealthy(id);
      return failed;
    },
    async recover(id) {
      const recovered = await workerManager.recover(id);
      healthChecker.markHealthy(id);
      return recovered;
    },
  };
  const eventPublisher = createEventPublisher();
  runService = createRunService({
    pool,
    eventPublisher,
    runtimeControl,
    gatewayUrl: `http://${config.host}:${config.gatewayPort}`,
    eventBatchMs: config.socketEventBatchMs,
    metricSampleMs: config.metricSampleMs,
  });
  const comparisonService = createComparisonService({ pool, runService, eventPublisher });
  const serverService = createServerService(pool);
  await runService.markInterrupted();
  const services = { runService, comparisonService, serverService };
  const app = createApp({ pool, services, logger: console });
  const httpServer = createServer(app);
  const io = createSocketServer(httpServer, {
    host: config.host,
    frontendPort: config.frontendPort,
    getRunSnapshot: (id) => runService.snapshot(id),
    getComparisonSnapshot: (id) => comparisonService.snapshot(id),
  });
  eventPublisher.attach(io);

  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(config.apiPort, config.host, resolve);
  });
  console.log(`LBS API ready at http://${config.host}:${config.apiPort}`);

  return {
    app,
    httpServer,
    io,
    services,
    workerManager,
    gateway,
    async close() {
      io.close();
      await new Promise((resolve) => httpServer.close(resolve));
      await gateway.close();
      await workerManager.stopAll();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const instance = await startApi();
  const shutdown = async () => {
    await instance.close();
    await getDatabasePool().end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
