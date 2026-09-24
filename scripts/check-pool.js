import { getDatabasePool } from '../backend/db/client/database-pool.js';
import { readConfig } from '../backend/config/validate-config.js';

const config = readConfig();
const pool = getDatabasePool();
try {
  const result = await pool.query(
    config.databaseType === 'mysql'
      ? 'select 1 as ok, database() as database_name, current_user() as account_name'
      : 'select 1 as ok, current_database() as database_name, current_user as account_name',
  );
  console.log({ databaseType: config.databaseType, ...result.rows[0] });
} finally {
  await pool.end();
}
