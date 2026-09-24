import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export const migrationRootDirectory = path.join(root, 'infra/db/migrate');
export const seedRootDirectory = path.join(root, 'infra/db/seed');

export function databaseMigrationDirectory(databaseType) {
  return path.join(migrationRootDirectory, databaseType);
}

export function databaseSeedDirectory(databaseType) {
  return path.join(seedRootDirectory, databaseType);
}

export function assertSqlFilename(file) {
  if (!/^\d{3}_[a-z0-9][a-z0-9_-]*\.sql$/.test(file)) {
    throw new Error(`SQL filename must look like 001_description.sql; received ${file}`);
  }
  return file;
}

export async function sqlFiles(directory) {
  return (await readdir(directory))
    .filter((file) => /^\d{3}_[a-z0-9][a-z0-9_-]*\.sql$/.test(file))
    .sort();
}

export async function readSqlFile(directory, file) {
  return readFile(path.join(directory, assertSqlFilename(file)), 'utf8');
}

export async function runSqlFile(client, directory, file) {
  const sql = await readSqlFile(directory, file);
  await client.query(sql);
}
