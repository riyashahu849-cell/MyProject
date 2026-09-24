import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertSqlFilename,
  readSqlFile,
  sqlFiles,
} from '../../backend/db/migration-runner/migration-utils.js';

const temporaryDirectories = [];

async function temporaryDirectory() {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), 'lbs-migrations-')
  );
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true })
    )
  );
});

describe('migration file utilities', () => {
  it('returns only numbered SQL files in lexical order', async () => {
    const directory = await temporaryDirectory();
    await Promise.all([
      writeFile(path.join(directory, '010_last.sql'), 'SELECT 10;'),
      writeFile(path.join(directory, '002_second.sql'), 'SELECT 2;'),
      writeFile(path.join(directory, '001_first.sql'), 'SELECT 1;'),
      writeFile(path.join(directory, 'notes.txt'), 'ignore me'),
    ]);

    expect(await sqlFiles(directory)).toEqual([
      '001_first.sql',
      '002_second.sql',
      '010_last.sql',
    ]);
  });

  it('rejects traversal and malformed names', () => {
    expect(() => assertSqlFilename('../001_hidden.sql'))
      .toThrow(/must look like/);
    expect(() => assertSqlFilename('1_short.sql'))
      .toThrow(/must look like/);
  });

  it('reads the requested safe SQL file', async () => {
    const directory = await temporaryDirectory();
    await writeFile(
      path.join(directory, '001_example.sql'),
      'SELECT 1 AS ok;'
    );

    expect(await readSqlFile(directory, '001_example.sql'))
      .toBe('SELECT 1 AS ok;');
  });
});