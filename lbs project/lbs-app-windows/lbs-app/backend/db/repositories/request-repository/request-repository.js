export function createRequestRepository(pool) {
  return {
    async insertBatch(runId, results) {
      if (!results.length) return 0;
      const client = await pool.connect();
      try {
        await client.query('begin');
        for (const result of results) {
          await client.query(`
            insert into request_results
              (run_id, request_id, sequence_no, attempt, client_key, server_key, status, error_code,
               arrived_at_ms, queued_at_ms, started_at_ms, finished_at_ms, queue_wait_ms, service_time_ms, response_time_ms)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
          `, [runId, result.requestId, result.sequence ?? null, result.attempt ?? 1, result.clientKey ?? null,
            result.serverId ?? null, result.status, result.errorCode ?? null, result.arrivedAtMs ?? null,
            result.queuedAtMs ?? null, result.startedAtMs ?? null, result.finishedAtMs ?? null,
            result.queueWaitMs ?? null, result.serviceTimeMs ?? null, result.responseTimeMs ?? null]);
        }
        await client.query('commit');
        return results.length;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
    async listForRun(runId) {
      const result = await pool.query('select * from request_results where run_id=$1 order by sequence_no, attempt, id', [runId]);
      return result.rows;
    },
  };
}

