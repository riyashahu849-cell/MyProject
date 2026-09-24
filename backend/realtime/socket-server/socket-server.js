import { Server } from 'socket.io';

export function createSocketServer(httpServer, { host = '127.0.0.1', frontendPort = 5173, getRunSnapshot = async () => null, getComparisonSnapshot = async () => null } = {}) {
  const allowedOrigins = new Set([`http://${host}:${frontendPort}`, `http://localhost:${frontendPort}`]);
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) callback(null, true);
        else callback(new Error('Only the local LBS frontend may connect.'));
      },
    },
  });

  io.on('connection', (socket) => {
    socket.on('run.join', async (runId, acknowledge = () => {}) => {
      if (typeof runId !== 'string' || runId.length > 80) return acknowledge({ ok: false, error: 'Invalid run ID.' });
      await socket.join(`run:${runId}`);
      const snapshot = await getRunSnapshot(runId);
      if (snapshot) socket.emit('run.snapshot', snapshot);
      return acknowledge({ ok: true });
    });

    socket.on('comparison.join', async (comparisonId, acknowledge = () => {}) => {
      if (typeof comparisonId !== 'string' || comparisonId.length > 80) return acknowledge({ ok: false, error: 'Invalid comparison ID.' });
      await socket.join(`comparison:${comparisonId}`);
      const snapshot = await getComparisonSnapshot(comparisonId);
      if (snapshot) socket.emit('comparison.progress', snapshot);
      return acknowledge({ ok: true });
    });
  });

  return io;
}
