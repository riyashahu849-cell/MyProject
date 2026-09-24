import express from 'express';
import { createAlgorithmsRouter } from '../api/routes/algorithms/algorithms-route.js';
import { createComparisonsRouter } from '../api/routes/comparisons/comparisons-route.js';
import { createHealthRouter } from '../api/routes/health/health-route.js';
import { createRunsRouter } from '../api/routes/runs/runs-route.js';
import { createScenariosRouter } from '../api/routes/scenarios/scenarios-route.js';
import { createServersRouter } from '../api/routes/servers/servers-route.js';
import { errorHandler, notFoundHandler } from '../api/middleware/error-handler/error-handler.js';
import { createExportService } from '../services/export-service/export-service.js';
import { createLocalRequestLogger } from './local-request-logger/local-request-logger.js';

export function createApp({ pool, services, logger = null }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use(createLocalRequestLogger(logger));
  app.use((request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });

  const exportService = createExportService({ runService: services.runService });
  app.use('/api/health', createHealthRouter({ pool }));
  app.use('/api/algorithms', createAlgorithmsRouter());
  app.use('/api/scenarios', createScenariosRouter());
  app.use('/api/servers', createServersRouter({ serverService: services.serverService }));
  app.use('/api/runs', createRunsRouter({ runService: services.runService, exportService }));
  app.use('/api/comparisons', createComparisonsRouter({ comparisonService: services.comparisonService }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
