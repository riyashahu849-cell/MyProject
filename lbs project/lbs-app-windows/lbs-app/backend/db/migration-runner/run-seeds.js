import { pathToFileURL } from 'node:url';
import { getDatabasePool } from '../client/database-pool.js';
import {
  databaseSeedDirectory,
  runSqlFile,
  sqlFiles,
} from './migration-utils.js';

export async function runSeeds({
  pool = getDatabasePool(),
  databaseType = pool.databaseType,
  directory = databaseSeedDirectory(databaseType),
  logger = console,
} = {}) {
  const files = await sqlFiles(directory);
  for (const file of files) {
    await runSqlFile(pool, directory, file);
    logger.log(`Seeded ${file}`);
  }
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = getDatabasePool();
  try {
    await runSeeds({ pool });
  } finally {
    await pool.end();
  }
}
