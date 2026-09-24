import { Router } from 'express';
import { z } from 'zod';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { validate } from '../../middleware/request-validation/request-validation.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';

const algorithmKeys = ['round-robin', 'weighted-round-robin', 'least-connections', 'least-response-time', 'ip-hash', 'random'];
const scenarioKeys = ['steady', 'burst', 'unequal-capacity', 'variable-duration', 'slow-server', 'failure-recovery', 'sticky-clients'];
const runServerSchema = z.object({
  id: z.string().min(1).max(50),
  name: z.string().min(1).max(80),
  host: z.literal('127.0.0.1').optional(),
  port: z.number().int().min(1024).max(65_535).optional(),
  weight: z.number().positive().max(100),
  capacity: z.number().int().positive().max(100),
  enabled: z.boolean().default(true),
}).strict();

export const runSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  algorithmKey: z.enum(algorithmKeys),
  scenarioKey: z.enum(scenarioKeys),
  runtimeMode: z.enum(['virtual', 'http']).default('virtual'),
  seed: z.union([z.string(), z.number()]).transform(String).default('class-demo'),
  durationMs: z.number().int().min(1_000).max(900_000).default(8_000),
  requestRate: z.number().min(0.5).max(50).default(6),
  playbackSpeed: z.number().min(0.5).max(20).default(4),
  servers: z.array(runServerSchema).min(2).max(6).optional(),
}).strict();

export function createRunsRouter({ runService, exportService }) {
  const router = Router();
  router.post('/', validate(runSchema), async (request, response, next) => {
    try { sendValidated(response, publicResponseSchemas.run, { run: await runService.start(request.validated) }, 202); } catch (error) { next(error); }
  });
  router.get('/', async (request, response, next) => {
    try {
      const limit = Math.min(100, Math.max(1, Number(request.query.limit) || 50));
      const offset = Math.max(0, Number(request.query.offset) || 0);
      sendValidated(response, publicResponseSchemas.runs, { runs: await runService.list({ limit, offset }) });
    } catch (error) { next(error); }
  });
  router.get('/:id', async (request, response, next) => {
    try {
      const run = await runService.get(request.params.id);
      if (!run) return response.status(404).json({ error: { code: 'RUN_NOT_FOUND', message: 'Run not found.' } });
      return sendValidated(response, publicResponseSchemas.run, { run });
    } catch (error) { return next(error); }
  });
  router.post('/:id/stop', async (request, response, next) => {
    try {
      if (!await runService.stop(request.params.id)) return response.status(409).json({ error: { code: 'RUN_NOT_ACTIVE', message: 'Run is not active.' } });
      return sendValidated(response, publicResponseSchemas.lifecycleStatus, { status: 'stopped' });
    } catch (error) { return next(error); }
  });
  router.post('/:id/servers/:serverId/fail', async (request, response, next) => {
    try {
      if (!await runService.failServer(request.params.id, request.params.serverId)) return response.status(409).json({ error: { code: 'FAILURE_NOT_AVAILABLE', message: 'Failure injection is available only for an active HTTP-mode run.' } });
      return sendValidated(response, publicResponseSchemas.serverHealth, { serverId: request.params.serverId, health: 'unhealthy' });
    } catch (error) { return next(error); }
  });
  router.post('/:id/servers/:serverId/recover', async (request, response, next) => {
    try {
      if (!await runService.recoverServer(request.params.id, request.params.serverId)) return response.status(409).json({ error: { code: 'RECOVERY_NOT_AVAILABLE', message: 'Recovery is available only for an active HTTP-mode run.' } });
      return sendValidated(response, publicResponseSchemas.serverHealth, { serverId: request.params.serverId, health: 'healthy' });
    } catch (error) { return next(error); }
  });
  router.get('/:id/export', async (request, response, next) => {
    try {
      const format = request.query.format === 'json' ? 'json' : 'csv';
      const exported = await exportService.run(request.params.id, format);
      if (!exported) return response.status(404).json({ error: { code: 'RUN_NOT_FOUND', message: 'Run not found.' } });
      response.type(exported.contentType).attachment(`lbs-run-${request.params.id}.${exported.extension}`).send(exported.body);
    } catch (error) { next(error); }
  });
  router.delete('/:id', async (request, response, next) => {
    try {
      if (!await runService.delete(request.params.id)) return response.status(409).json({ error: { code: 'RUN_NOT_DELETED', message: 'Active or missing run was not deleted.' } });
      return response.status(204).end();
    } catch (error) { return next(error); }
  });
  return router;
}
