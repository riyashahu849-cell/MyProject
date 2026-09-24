export function createRunRepository(pool) {
  return {
    async create(run, servers) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query(`
          insert into experiment_runs
            (id, name, algorithm_key, scenario_key, runtime_mode, seed, status, manifest_hash, config_json, app_version, comparison_id)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        `, [run.id, run.name, run.algorithmKey, run.scenarioKey, run.runtimeMode, run.seed, run.status, run.manifestHash, run.config, run.appVersion, run.comparisonId ?? null]);
        for (const server of servers) {
          await client.query(`
            insert into run_servers (run_id, server_key, name, host, port, weight, capacity, initial_health, enabled)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
          `, [run.id, server.id, server.name, server.host ?? null, server.port ?? null, server.weight, server.capacity, server.health ?? 'healthy', server.enabled !== false]);
        }
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
      return this.get(run.id);
    },
    async finalize(id, status, summary = null) {
      await pool.query(`
        update experiment_runs set status=$2, summary_json=$3, ended_at=now()
        where id=$1
      `, [id, status, summary]);
      return this.get(id);
    },
    async get(id) {
      const [runResult, serverResult] = await Promise.all([
        pool.query('select * from experiment_runs where id=$1', [id]),
        pool.query('select * from run_servers where run_id=$1 order by server_key', [id]),
      ]);
      const run = runResult.rows[0];
      return run ? { ...run, servers: serverResult.rows } : null;
    },
    async list({ limit = 50, offset = 0 } = {}) {
      const result = await pool.query(`
        select * from experiment_runs order by created_at desc limit $1 offset $2
      `, [limit, offset]);
      return result.rows;
    },
    async delete(id) {
      const result = await pool.query('delete from experiment_runs where id=$1', [id]);
      return result.rowCount > 0;
    },
    async markInterrupted() {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const pending = await client.query(`
          select id from experiment_runs
          where status in ('running','pending') for update
        `);
        await client.query(`
          update experiment_runs set status='interrupted', ended_at=now()
          where status in ('running','pending')
        `);
        await client.query('commit');
        return pending.rows.map((row) => row.id);
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
