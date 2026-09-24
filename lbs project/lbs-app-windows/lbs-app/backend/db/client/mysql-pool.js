import mysql from 'mysql2/promise';
import { readConfig } from '../../config/validate-config.js';

const JSON_COLUMNS = new Set([
  'algorithm_keys',
  'config_json',
  'details_json',
  'summary_json',
]);

function serializeValue(value) {
  if (value === null || value === undefined || value instanceof Date || Buffer.isBuffer(value)) {
    return value;
  }
  if (Array.isArray(value) || typeof value === 'object') return JSON.stringify(value);
  return value;
}

export function compileMySqlQuery(sql, parameters = []) {
  const values = [];
  const statement = sql.replace(/\$(\d+)/g, (placeholder, rawIndex) => {
    const index = Number(rawIndex) - 1;
    if (index < 0 || index >= parameters.length) {
      throw new Error(`Missing value for SQL placeholder ${placeholder}`);
    }
    values.push(serializeValue(parameters[index]));
    return '?';
  });
  return { sql: statement, values };
}

function normalizeRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const normalized = { ...row };
  for (const [key, value] of Object.entries(normalized)) {
    if (JSON_COLUMNS.has(key) && typeof value === 'string') {
      try {
        normalized[key] = JSON.parse(value);
      } catch {
        // Leave malformed stored data visible to callers instead of hiding it.
      }
    }
  }
  if ('enabled' in normalized) normalized.enabled = Boolean(normalized.enabled);
  return normalized;
}

function normalizeResult(result) {
  if (Array.isArray(result)) {
    return { rows: result.map(normalizeRow), rowCount: result.length };
  }
  return {
    rows: [],
    rowCount: result?.affectedRows ?? 0,
    insertId: result?.insertId,
  };
}

function wrapQueryTarget(target, release) {
  return {
    databaseType: 'mysql',
    async query(sql, parameters = []) {
      const compiled = compileMySqlQuery(sql, parameters);
      const [result] = await target.query(compiled.sql, compiled.values);
      return normalizeResult(result);
    },
    release,
  };
}

export function createMySqlPool({ connectionString, max = 10 } = {}) {
  const config = connectionString
    ? readConfig({ DATABASE_TYPE: 'mysql', MYSQL_DATABASE_URL: connectionString })
    : readConfig({ DATABASE_TYPE: 'mysql' });
  const url = new URL(config.databaseUrl);
  const nativePool = mysql.createPool({
    host: url.hostname.replace(/^\[(.*)\]$/, '$1'),
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    connectionLimit: max,
    decimalNumbers: true,
    multipleStatements: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    charset: 'utf8mb4',
    timezone: 'Z',
  });
  const pool = wrapQueryTarget(nativePool);
  pool.connect = async () => {
    const connection = await nativePool.getConnection();
    return wrapQueryTarget(connection, () => connection.release());
  };
  pool.end = () => nativePool.end();
  return pool;
}
