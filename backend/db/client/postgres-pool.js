import { Pool } from 'pg';
import { readConfig } from '../../config/validate-config.js';

let sharedPool;

export function createPostgresPool({ connectionString, ...options } = {}) {
  const config = connectionString
    ? readConfig({ DATABASE_TYPE: 'postgresql', POSTGRESQL_DATABASE_URL: connectionString })
    : readConfig({ DATABASE_TYPE: 'postgresql' });
  const pool = new Pool({ connectionString: config.databaseUrl, max: 10, ...options });
  Object.defineProperty(pool, 'databaseType', { value: 'postgresql', enumerable: true });
  return pool;
}

export function getPostgresPool() {
  if (!sharedPool) sharedPool = createPostgresPool();
  return sharedPool;
}

export async function closePostgresPool() {
  if (sharedPool) await sharedPool.end();
  sharedPool = undefined;
}
