import { z } from 'zod';

const algorithmSchema = z.object({
  key: z.string(),
  name: z.string(),
  rule: z.string(),
  strengths: z.string(),
  weakness: z.string(),
  idealScenario: z.string(),
  example: z.string(),
}).strict();

const scenarioSchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  lesson: z.string(),
  defaults: z.object({ requestRate: z.number(), durationMs: z.number().int() }).strict(),
}).strict();

const serverSchema = z.object({
  id: z.string(),
  name: z.string(),
  host: z.string(),
  port: z.number().int(),
  weight: z.coerce.number(),
  capacity: z.number().int(),
  enabled: z.boolean(),
  created_at: z.union([z.string(), z.date()]).optional(),
  updated_at: z.union([z.string(), z.date()]).optional(),
}).strict();

const identifiedObject = z.object({ id: z.string() }).passthrough();

export const publicResponseSchemas = Object.freeze({
  health: z.object({
    status: z.literal('ready'),
    database: z.literal('ready'),
    localOnly: z.literal(true),
    now: z.string(),
  }).strict(),
  algorithms: z.object({ algorithms: z.array(algorithmSchema).length(6) }).strict(),
  scenarios: z.object({ scenarios: z.array(scenarioSchema).length(7) }).strict(),
  servers: z.object({ servers: z.array(serverSchema) }).strict(),
  server: z.object({ server: serverSchema }).strict(),
  run: z.object({ run: identifiedObject }).strict(),
  runs: z.object({ runs: z.array(identifiedObject) }).strict(),
  comparison: z.object({ comparison: identifiedObject }).strict(),
  lifecycleStatus: z.object({ status: z.string().min(1) }).strict(),
  serverHealth: z.object({ serverId: z.string(), health: z.enum(['healthy', 'unhealthy']) }).strict(),
});
