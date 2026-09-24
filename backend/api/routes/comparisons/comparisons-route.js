import { Router } from 'express';
import { z } from 'zod';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { validate } from '../../middleware/request-validation/request-validation.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';
import { runSchema } from '../runs/runs-route.js';

const comparisonSchema = runSchema.omit({ algorithmKey: true, name: true, playbackSpeed: true }).extend({
  algorithmKeys: z.array(z.enum(['round-robin', 'weighted-round-robin', 'least-connections', 'least-response-time', 'ip-hash', 'random'])).min(2).max(6)
    .refine((keys) => new Set(keys).size === keys.length, 'Choose each algorithm only once.'),
});

export function createComparisonsRouter({ comparisonService }) {
  const router = Router();
  router.post('/', validate(comparisonSchema), async (request, response, next) => {
    try { sendValidated(response, publicResponseSchemas.comparison, { comparison: await comparisonService.start(request.validated) }, 202); } catch (error) { next(error); }
  });
  router.get('/:id', async (request, response, next) => {
    try {
      const comparison = await comparisonService.get(request.params.id);
      if (!comparison) return response.status(404).json({ error: { code: 'COMPARISON_NOT_FOUND', message: 'Comparison not found.' } });
      return sendValidated(response, publicResponseSchemas.comparison, { comparison });
    } catch (error) { return next(error); }
  });
  router.post('/:id/stop', async (request, response, next) => {
    try {
      if (!await comparisonService.stop(request.params.id)) return response.status(409).json({ error: { code: 'COMPARISON_NOT_ACTIVE', message: 'Comparison is not active.' } });
      return sendValidated(response, publicResponseSchemas.lifecycleStatus, { status: 'stopping' });
    } catch (error) { return next(error); }
  });
  return router;
}
