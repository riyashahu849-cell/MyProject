import { Router } from 'express';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';

export function createHealthRouter({ pool }) {
  const router = Router();
  router.get('/', async (request, response, next) => {
    try {
      await pool.query('select 1');
      sendValidated(response, publicResponseSchemas.health, { status: 'ready', database: 'ready', localOnly: true, now: new Date().toISOString() });
    } catch (error) {
      error.status = 503;
      error.code = 'DATABASE_UNAVAILABLE';
      next(error);
    }
  });
  return router;
}
