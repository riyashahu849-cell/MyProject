export function createServerEventRepository(pool) {
  return {
    async insertBatch(runId, events) {
      if (!events.length) return 0;
      const client = await pool.connect();
      try {
        await client.query('begin');
        for (const event of events) {
          await client.query(`
            insert into server_events (run_id, server_key, event_type, simulation_time_ms, details_json)
            values ($1,$2,$3,$4,$5)
          `, [runId, event.payload.serverId, event.type, event.simulationTimeMs, event.payload]);
        }
        await client.query('commit');
        return events.length;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
    async listForRun(runId) {
      const result = await pool.query('select * from server_events where run_id=$1 order by simulation_time_ms, id', [runId]);
      return result.rows;
    },
  };
}
