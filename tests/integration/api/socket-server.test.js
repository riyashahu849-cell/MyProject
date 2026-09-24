import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient } from 'socket.io-client';
import { createSocketServer } from '../../../backend/realtime/socket-server/socket-server.js';
import { createEventPublisher } from '../../../backend/realtime/event-publisher/event-publisher.js';

let client;
let io;
let httpServer;

afterEach(async () => {
  client?.close();
  io?.close();
  if (httpServer?.listening) await new Promise((resolve) => httpServer.close(resolve));
});

describe('Socket.IO run rooms', () => {
  it('joins a run room and immediately sends a reconnect snapshot', async () => {
    httpServer = createServer();
    io = createSocketServer(httpServer, { getRunSnapshot: async (id) => ({ id, status: 'running', summary: null }) });
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    client = createClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    await new Promise((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    const snapshotPromise = new Promise((resolve) => client.once('run.snapshot', resolve));
    const acknowledgement = await new Promise((resolve) => client.emit('run.join', 'run-1', resolve));
    expect(acknowledgement).toEqual({ ok: true });
    await expect(snapshotPromise).resolves.toMatchObject({ id: 'run-1', status: 'running' });
  });

  it('joins a comparison room and publishes a versioned completion event', async () => {
    httpServer = createServer();
    io = createSocketServer(httpServer, { getComparisonSnapshot: async (id) => ({ id, status: 'running', completed: 1, total: 2 }) });
    const publisher = createEventPublisher();
    publisher.attach(io);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    client = createClient(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    await new Promise((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    const snapshotPromise = new Promise((resolve) => client.once('comparison.progress', resolve));
    await new Promise((resolve) => client.emit('comparison.join', 'comparison-1', resolve));
    await expect(snapshotPromise).resolves.toMatchObject({ id: 'comparison-1', status: 'running' });
    const completedPromise = new Promise((resolve) => client.once('comparison.completed', resolve));
    publisher.publishComparison('comparison-1', { status: 'completed', completed: 2, total: 2 });
    await expect(completedPromise).resolves.toMatchObject({ schemaVersion: '1.0', comparisonId: 'comparison-1', status: 'completed', sequence: 2 });
  });
});
