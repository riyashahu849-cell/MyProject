import express from 'express';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const workSchema = z.object({
  requestId: z.string().min(1).max(120),
  serviceTimeMs: z.number().int().min(1).max(10_000),
  shouldFail: z.boolean().default(false),
});

export function createHttpWorker({ id, capacity = 2 }) {
  const state = { id, capacity, active: 0, completed: 0, failed: 0, startedAt: Date.now() };
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', (request, response) => response.json({ status: 'healthy', workerId: id, active: state.active, capacity }));
  app.get('/metrics', (request, response) => response.json({ ...state, uptimeMs: Date.now() - state.startedAt }));
  app.post('/work', async (request, response) => {
    const parsed = workSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: 'INVALID_WORK', issues: parsed.error.issues } });
    const work = parsed.data;
    const acceptedAt = Date.now();
    state.active += 1;
    await new Promise((resolve) => setTimeout(resolve, work.serviceTimeMs));
    state.active -= 1;
    if (work.shouldFail) {
      state.failed += 1;
      return response.status(503).json({ error: { code: 'SIMULATED_WORKER_FAILURE', workerId: id } });
    }
    state.completed += 1;
    return response.json({
      requestId: work.requestId,
      workerId: id,
      acceptedAt,
      completedAt: Date.now(),
      serviceTimeMs: work.serviceTimeMs,
      activeAfter: state.active,
    });
  });

  return { app, state };
}

export async function startHttpWorker({
  id = process.env.WORKER_ID ?? 'server-1',
  host = process.env.HOST ?? '127.0.0.1',
  port = Number(process.env.WORKER_PORT ?? 4101),
  capacity = Number(process.env.WORKER_CAPACITY ?? 2),
} = {}) {
  if (host !== '127.0.0.1') throw new Error('HTTP workers must bind to 127.0.0.1.');
  const { app, state } = createHttpWorker({ id, capacity });
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(port, host, () => resolve(listener));
    listener.once('error', reject);
  });
  const actualPort = server.address().port;
  console.log(`${id} ready at http://${host}:${actualPort}`);
  return { id, app, state, server, port: actualPort, close: () => new Promise((resolve) => server.close(resolve)) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const instance = await startHttpWorker();
  const shutdown = async () => { await instance.close(); process.exit(0); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

