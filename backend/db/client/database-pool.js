import { readConfig } from '../../config/validate-config.js';
import { createMySqlPool } from './mysql-pool.js';
import { createPostgresPool } from './postgres-pool.js';

let sharedPool;

export function createDatabasePool({
  config = readConfig(),
  databaseType = config.databaseType,
  connectionString = config.databaseUrl,
  ...options
} = {}) {
  if (databaseType === 'mysql') {
    return createMySqlPool({ connectionString, ...options });
  }
  if (databaseType === 'postgresql') {
    return createPostgresPool({ connectionString, ...options });
  }
  throw new Error(`Unsupported database type: ${databaseType}`);
}

export function getDatabasePool() {
  if (!sharedPool) sharedPool = createDatabasePool();
  return sharedPool;
}

export async function closeDatabasePool() {
  if (sharedPool) await sharedPool.end();
  sharedPool = undefined;
}
