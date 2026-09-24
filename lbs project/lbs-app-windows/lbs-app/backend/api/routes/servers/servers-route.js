import { Router } from 'express';
import { z } from 'zod';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { validate } from '../../middleware/request-validation/request-validation.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';

const serverSchema = z.object({
  id: z.string().min(1).max(50),
  name: z.string().min(1).max(80),
  host: z.literal('127.0.0.1').default('127.0.0.1'),
  port: z.number().int().min(1024).max(65_535),
  weight: z.number().positive().max(100),
  capacity: z.number().int().positive().max(100),
  enabled: z.boolean().default(true),
});

export function createServersRouter({ serverService }) {
  const router = Router();
  router.get('/', async (request, response, next) => {
    try { sendValidated(response, publicResponseSchemas.servers, { servers: await serverService.list() }); } catch (error) { next(error); }
  });
  router.put('/:id', validate(serverSchema), async (request, response, next) => {
    try {
      if (request.params.id !== request.validated.id) return response.status(400).json({ error: { code: 'ID_MISMATCH', message: 'Path and body server IDs must match.' } });
      return sendValidated(response, publicResponseSchemas.server, { server: await serverService.upsert(request.validated) });
    } catch (error) { return next(error); }
  });
  return router;
}
