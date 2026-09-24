export function createMetricRepository(pool) {
  return {
    async insertSamples(runId, samples) {
      if (!samples.length) return 0;
      const client = await pool.connect();
      let inserted = 0;
      try {
        await client.query('begin');
        for (const sample of samples) {
          for (const server of sample.servers) {
            await client.query(`
              insert into metric_samples
                (run_id, server_key, simulation_time_ms, active_connections, queue_depth,
                 simulated_cpu_pct, simulated_memory_pct, completed_count, failed_attempts, average_response_ms)
              values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            `, [runId, server.id, sample.simulationTimeMs, server.activeConnections, server.queueDepth,
              server.simulatedCpuPct, server.simulatedMemoryPct, server.completedCount,
              server.failedAttempts, server.averageResponseMs]);
            inserted += 1;
          }
        }
        await client.query('commit');
        return inserted;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
    async listForRun(runId) {
      const result = await pool.query('select * from metric_samples where run_id=$1 order by simulation_time_ms, server_key', [runId]);
      return result.rows;
    },
  };
}

