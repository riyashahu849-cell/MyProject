import { describe, expect, it } from 'vitest';
import { readConfig } from '../../backend/config/validate-config.js';

describe('local-only configuration', () => {
  it('accepts loopback hosts', () => {
    expect(readConfig({ HOST: '127.0.0.1' }).host).toBe('127.0.0.1');
  });

  it('rejects public listeners', () => {
    expect(() => readConfig({ HOST: '0.0.0.0' })).toThrow(/exactly 127\.0\.0\.1/);
  });

  it('requires the explicit IPv4 loopback bind address', () => {
    expect(() => readConfig({ HOST: 'localhost' })).toThrow(/exactly 127\.0\.0\.1/);
  });

  it('rejects remote databases', () => {
    expect(() => readConfig({
      DATABASE_TYPE: 'mysql',
      MYSQL_DATABASE_URL: 'mysql://user:pass@example.com/db',
    })).toThrow(/loopback/);
    expect(() => readConfig({
      DATABASE_TYPE: 'postgresql',
      POSTGRESQL_DATABASE_URL: 'postgresql://user:pass@example.com/db',
    })).toThrow(/loopback/);
  });

  it('defaults to MySQL on port 3306', () => {
    const config = readConfig({
      DATABASE_TYPE: undefined,
      DATABASE_URL: undefined,
      MYSQL_DATABASE_URL: undefined,
      POSTGRESQL_DATABASE_URL: undefined,
    });
    expect(config.databaseType).toBe('mysql');
    expect(new URL(config.databaseUrl).port).toBe('3306');
  });

  it('switches the selected URL by changing only DATABASE_TYPE', () => {
    const urls = {
      DATABASE_URL: 'postgresql://stale:stale@127.0.0.1:5999/stale',
      MYSQL_DATABASE_URL: 'mysql://mysql_user:pass@127.0.0.1:3307/mysql_db',
      POSTGRESQL_DATABASE_URL: 'postgresql://pg_user:pass@127.0.0.1:5433/pg_db',
    };
    expect(readConfig({ ...urls, DATABASE_TYPE: 'mysql' })).toMatchObject({
      databaseType: 'mysql',
      databaseUrl: urls.MYSQL_DATABASE_URL,
    });
    expect(readConfig({ ...urls, DATABASE_TYPE: 'postgresql' })).toMatchObject({
      databaseType: 'postgresql',
      databaseUrl: urls.POSTGRESQL_DATABASE_URL,
    });
  });

  it('rejects a URL whose protocol does not match the selected database', () => {
    expect(() => readConfig({
      DATABASE_TYPE: 'mysql',
      MYSQL_DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/lbs',
    })).toThrow(/must use mysql/);
    expect(() => readConfig({
      DATABASE_TYPE: 'postgresql',
      POSTGRESQL_DATABASE_URL: 'mysql://user:pass@127.0.0.1:3306/lbs',
    })).toThrow(/must use postgresql/);
  });

  it('rejects conflicting local ports', () => {
    expect(() => readConfig({ API_PORT: '4101', WORKER_PORTS: '4101,4102,4103' })).toThrow(/must be unique/);
    expect(() => readConfig({ WORKER_PORTS: '4101,4102' })).toThrow(/three to six/);
  });
});
