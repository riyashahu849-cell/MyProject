import { z } from 'zod';
import { loadEnv } from './load-env.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const DATABASE_DEFAULTS = Object.freeze({
  mysql: 'mysql://lbs_app:lbs_local_dev@127.0.0.1:3306/lbs_app',
  postgresql: 'postgresql://lbs_app:lbs_local_dev@127.0.0.1:5432/lbs_app',
});

const envSchema = z.object({
  HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1024).max(65_535).default(3000),
  FRONTEND_PORT: z.coerce.number().int().min(1024).max(65_535).default(5173),
  GATEWAY_PORT: z.coerce.number().int().min(1024).max(65_535).default(4000),
  WORKER_PORTS: z.string().default('4101,4102,4103'),
  DATABASE_TYPE: z.enum(['mysql', 'postgresql']).default('mysql'),
  MYSQL_DATABASE_URL: z.string().default(DATABASE_DEFAULTS.mysql),
  POSTGRESQL_DATABASE_URL: z.string().default(DATABASE_DEFAULTS.postgresql),
  DATABASE_URL: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  SOCKET_EVENT_BATCH_MS: z.coerce.number().int().min(20).max(2_000).default(100),
  METRIC_SAMPLE_MS: z.coerce.number().int().min(100).max(10_000).default(1000),
});

function assertLoopback(host, label) {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`${label} must use a loopback host; received ${host}`);
  }
}

export function readConfig(overrides = {}) {
  const env = loadEnv();
  const source = { ...env, ...overrides };
  const parsed = envSchema.parse(source);
  if (parsed.HOST !== '127.0.0.1') throw new Error(`HOST must be exactly 127.0.0.1; received ${parsed.HOST}`);

  // DATABASE_URL remains a backward-compatible fallback. Once DATABASE_TYPE is
  // present, the selected engine-specific URL wins so changing one value flips
  // the entire application between databases.
  const hasExplicitDatabaseType = source.DATABASE_TYPE !== undefined && source.DATABASE_TYPE !== '';
  let databaseType = parsed.DATABASE_TYPE;
  if (!hasExplicitDatabaseType && parsed.DATABASE_URL) {
    const legacyProtocol = new URL(parsed.DATABASE_URL).protocol;
    if (legacyProtocol === 'mysql:') databaseType = 'mysql';
    else if (['postgres:', 'postgresql:'].includes(legacyProtocol)) databaseType = 'postgresql';
  }
  const selectedUrl = hasExplicitDatabaseType
    ? (databaseType === 'mysql' ? parsed.MYSQL_DATABASE_URL : parsed.POSTGRESQL_DATABASE_URL)
    : (parsed.DATABASE_URL
      ?? (databaseType === 'mysql' ? parsed.MYSQL_DATABASE_URL : parsed.POSTGRESQL_DATABASE_URL));
  const databaseUrl = new URL(selectedUrl);
  const allowedProtocols = databaseType === 'mysql'
    ? new Set(['mysql:'])
    : new Set(['postgres:', 'postgresql:']);
  if (!allowedProtocols.has(databaseUrl.protocol)) {
    throw new Error(`${databaseType === 'mysql' ? 'MYSQL_DATABASE_URL' : 'POSTGRESQL_DATABASE_URL'} must use ${databaseType}.`);
  }
  assertLoopback(databaseUrl.hostname, `${databaseType === 'mysql' ? 'MYSQL_DATABASE_URL' : 'POSTGRESQL_DATABASE_URL'}`);

  const workerPorts = parsed.WORKER_PORTS.split(',').map((value) => Number(value.trim()));
  if (workerPorts.length < 3 || workerPorts.length > 6 || workerPorts.some((port) => !Number.isInteger(port) || port < 1024 || port > 65_535)) {
    throw new Error('WORKER_PORTS must contain three to six comma-separated local ports');
  }
  const applicationPorts = [parsed.API_PORT, parsed.FRONTEND_PORT, parsed.GATEWAY_PORT, ...workerPorts];
  if (new Set(applicationPorts).size !== applicationPorts.length) throw new Error('API, frontend, gateway, and worker ports must be unique.');

  return Object.freeze({
    host: parsed.HOST,
    apiPort: parsed.API_PORT,
    frontendPort: parsed.FRONTEND_PORT,
    gatewayPort: parsed.GATEWAY_PORT,
    workerPorts,
    databaseType,
    databaseUrl: selectedUrl,
    logLevel: parsed.LOG_LEVEL,
    socketEventBatchMs: parsed.SOCKET_EVENT_BATCH_MS,
    metricSampleMs: parsed.METRIC_SAMPLE_MS,
  });
}

export { LOOPBACK_HOSTS };
