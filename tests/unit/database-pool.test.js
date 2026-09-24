import { describe, expect, it } from 'vitest';
import { createDatabasePool } from '../../backend/db/client/database-pool.js';
import {
  compileMySqlQuery,
  createMySqlPool,
} from '../../backend/db/client/mysql-pool.js';
import { createPostgresPool } from '../../backend/db/client/postgres-pool.js';
import { resetDatabase } from '../../backend/db/migration-runner/reset-database.js';

describe('database pool selection', () => {
  it('creates either lazy driver without connecting to a database server', async () => {
    const mysql = createDatabasePool({
      config: {
        databaseType: 'mysql',
        databaseUrl: 'mysql://lbs_app:lbs_local_dev@127.0.0.1:3306/lbs_app',
      },
    });
    const postgresql = createDatabasePool({
      config: {
        databaseType: 'postgresql',
        databaseUrl: 'postgresql://lbs_app:lbs_local_dev@127.0.0.1:5432/lbs_app',
      },
    });

    expect(mysql.databaseType).toBe('mysql');
    expect(postgresql.databaseType).toBe('postgresql');
    await Promise.all([mysql.end(), postgresql.end()]);
  });

  it('reorders numbered PostgreSQL placeholders for MySQL', () => {
    expect(compileMySqlQuery(
      'update runs set status=$2, summary=$3 where id=$1',
      ['run-1', 'completed', { requests: 4 }],
    )).toEqual({
      sql: 'update runs set status=?, summary=? where id=?',
      values: ['completed', '{"requests":4}', 'run-1'],
    });
  });

  it('validates explicit driver URLs against the local-only boundary', () => {
    expect(() => createMySqlPool({
      connectionString: 'mysql://user:pass@example.com:3306/lbs_app',
    })).toThrow(/loopback/);
    expect(() => createPostgresPool({
      connectionString: 'postgresql://user:pass@example.com:5432/lbs_app',
    })).toThrow(/loopback/);
  });

  it('rejects an unknown database type before reset SQL runs', async () => {
    await expect(resetDatabase({
      confirmed: true,
      pool: { databaseType: 'sqlite' },
    })).rejects.toThrow(/Unsupported database type/);
  });
});
