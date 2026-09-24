export function createComparisonRepository(pool) {
  return {
    async create(comparison) {
      await pool.query(`
        insert into comparison_runs
          (id, scenario_key, seed, workload_hash, algorithm_keys, status, config_json)
        values ($1,$2,$3,$4,$5,$6,$7)
      `, [comparison.id, comparison.scenarioKey, comparison.seed, comparison.workloadHash,
        comparison.algorithmKeys, comparison.status, comparison.config]);
      return this.get(comparison.id);
    },
    async finalize(id, status, summary) {
      await pool.query(`
        update comparison_runs set status=$2, summary_json=$3, ended_at=now() where id=$1
      `, [id, status, summary]);
      return this.get(id);
    },
    async get(id) {
      const result = await pool.query('select * from comparison_runs where id=$1', [id]);
      return result.rows[0] ?? null;
    },
  };
}
