import { Router } from 'express';
import { listAlgorithms } from '../../../../algo/registry/algorithm-registry.js';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';

export function createAlgorithmsRouter() {
  const router = Router();
  router.get('/', (request, response) => sendValidated(response, publicResponseSchemas.algorithms, { algorithms: listAlgorithms() }));
  return router;
}
