import { pathToFileURL } from 'node:url';
import { getDatabasePool } from '../client/database-pool.js';
import {
  databaseMigrationDirectory,
  runSqlFile,
  sqlFiles,
} from './migration-utils.js';

export async function runMigrations({
  pool = getDatabasePool(),
  databaseType = pool.databaseType,
  directory = databaseMigrationDirectory(databaseType),
  logger = console,
} = {}) {
  const migrationTableSql = databaseType === 'mysql'
    ? `create table if not exists schema_migrations (
        filename varchar(255) primary key,
        applied_at timestamp(3) not null default current_timestamp(3)
      ) engine=InnoDB`
    : `create table if not exists schema_migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      )`;
  await pool.query(migrationTableSql);
  const appliedResult = await pool.query('select filename from schema_migrations');
  const applied = new Set(appliedResult.rows.map((row) => row.filename));
  const completed = [];

  for (const file of await sqlFiles(directory)) {
    if (applied.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query('begin');
      await runSqlFile(client, directory, file);
      await client.query('insert into schema_migrations (filename) values ($1)', [file]);
      await client.query('commit');
      completed.push(file);
      logger.log(`Applied ${file}`);
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }
  return completed;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = getDatabasePool();
  try {
    const applied = await runMigrations({ pool });
    console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is already current.');
  } finally {
    await pool.end();
  }
}
