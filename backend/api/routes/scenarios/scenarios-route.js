import { Router } from 'express';
import { listScenarios } from '../../../../simulator/scenarios/scenario-registry.js';
import { publicResponseSchemas } from '../../contracts/public-response-schemas/public-response-schemas.js';
import { sendValidated } from '../../middleware/response-validation/response-validation.js';

export function createScenariosRouter() {
  const router = Router();
  router.get('/', (request, response) => sendValidated(response, publicResponseSchemas.scenarios, { scenarios: listScenarios() }));
  return router;
}
