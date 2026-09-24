create table if not exists metric_samples (
  id bigserial primary key,
  run_id uuid not null references experiment_runs(id) on delete cascade,
  server_key text not null,
  simulation_time_ms integer not null,
  active_connections integer not null,
  queue_depth integer not null,
  simulated_cpu_pct numeric(8, 2) not null,
  simulated_memory_pct numeric(8, 2) not null,
  completed_count integer not null,
  failed_attempts integer not null,
  average_response_ms numeric(12, 2) not null,
  created_at timestamptz not null default now(),
  constraint metric_samples_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
);

create index if not exists metric_samples_run_time_idx on metric_samples (run_id, simulation_time_ms);
