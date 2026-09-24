import { describe, expect, it } from 'vitest';
import { startLocalGateway } from '../../../simulator/gateway/local-gateway/start-gateway.js';
import { forwardRequest } from '../../../simulator/gateway/request-forwarder/request-forwarder.js';
import { createWorkerManager } from '../../../simulator/workers/worker-manager/worker-manager.js';

describe('localhost routing boundary', () => {
  const remote = { id: 'remote', host: 'example.com', port: 4101, capacity: 1, weight: 1 };

  it('rejects remote workers at manager, gateway, and forwarding boundaries', async () => {
    expect(() => createWorkerManager([remote])).toThrow(/only 127\.0\.0\.1/);
    await expect(startLocalGateway({ serverConfigs: [remote] })).rejects.toThrow(/must all use 127\.0\.0\.1/);
    await expect(forwardRequest(remote, { requestId: 'blocked', serviceTimeMs: 1 })).rejects.toMatchObject({ code: 'NON_LOCAL_WORKER' });
  });
});
