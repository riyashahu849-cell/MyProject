import { createServerRepository } from '../../db/repositories/server-repository/server-repository.js';

export function createServerService(pool) {
  const repository = createServerRepository(pool);
  return {
    list: () => repository.list(),
    upsert: (server) => repository.upsert(server),
  };
}

