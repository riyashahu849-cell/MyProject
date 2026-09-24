export function createServerRepository(pool) {
  return {
    async list() {
      const result = await pool.query('select * from servers order by port');
      return result.rows;
    },
    async upsert(server) {
      const upsertClause = pool.databaseType === 'mysql'
        ? `on duplicate key update
          name=values(name), host=values(host), port=values(port),
          weight=values(weight), capacity=values(capacity),
          enabled=values(enabled), updated_at=now()`
        : `on conflict (id) do update set
          name=excluded.name, host=excluded.host, port=excluded.port,
          weight=excluded.weight, capacity=excluded.capacity,
          enabled=excluded.enabled, updated_at=now()`;
      await pool.query(`
        insert into servers (id, name, host, port, weight, capacity, enabled)
        values ($1, $2, $3, $4, $5, $6, $7)
        ${upsertClause}
      `, [server.id, server.name, server.host, server.port, server.weight, server.capacity, server.enabled]);
      const result = await pool.query('select * from servers where id=$1', [server.id]);
      return result.rows[0];
    },
  };
}
