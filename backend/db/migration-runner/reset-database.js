import { pathToFileURL } from 'node:url';
import { getDatabasePool } from '../client/database-pool.js';
import { runMigrations } from './run-migrations.js';
import { runSeeds } from './run-seeds.js';

function assertExpectedDatabase(name) {
  if (name !== 'lbs_app' && !name.startsWith('lbs_test')) {
    throw new Error(`Refusing to reset unexpected database ${name}`);
  }
}

async function resetMySql(pool) {
  const client = await pool.connect();
  let checksDisabled = false;
  try {
    const database = await client.query('select database() as name');
    assertExpectedDatabase(database.rows[0].name);
    const tables = await client.query('show tables');
    await client.query('set foreign_key_checks = 0');
    checksDisabled = true;
    for (const row of tables.rows) {
      const table = Object.values(row)[0];
      if (!/^[a-z0-9_]+$/i.test(table)) throw new Error(`Unsafe table name returned by MySQL: ${table}`);
      await client.query(`drop table if exists \`${table}\``);
    }
  } finally {
    if (checksDisabled) await client.query('set foreign_key_checks = 1');
    client.release();
  }
}

async function resetPostgreSql(pool) {
  const database = await pool.query('select current_database() as name');
  assertExpectedDatabase(database.rows[0].name);
  await pool.query('drop schema public cascade; create schema public');
}

export async function resetDatabase({ pool = getDatabasePool(), confirmed = false } = {}) {
  if (!confirmed) throw new Error('Database reset requires --yes. This deletes local LBS development data.');
  if (pool.databaseType === 'mysql') await resetMySql(pool);
  else if (pool.databaseType === 'postgresql') await resetPostgreSql(pool);
  else throw new Error(`Unsupported database type for reset: ${pool.databaseType ?? 'unknown'}`);
  await runMigrations({ pool });
  await runSeeds({ pool });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = getDatabasePool();
  try {
    await resetDatabase({ pool, confirmed: process.argv.includes('--yes') });
    console.log('Local LBS database reset complete.');
  } finally {
    await pool.end();
  }
}
