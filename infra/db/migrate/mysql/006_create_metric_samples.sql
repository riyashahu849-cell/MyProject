create table if not exists metric_samples (
  id bigint not null auto_increment primary key,
  run_id char(36) character set ascii collate ascii_bin not null,
  server_key varchar(64) character set ascii collate ascii_bin not null,
  simulation_time_ms integer not null,
  active_connections integer not null,
  queue_depth integer not null,
  simulated_cpu_pct decimal(8, 2) not null,
  simulated_memory_pct decimal(8, 2) not null,
  completed_count integer not null,
  failed_attempts integer not null,
  average_response_ms decimal(12, 2) not null,
  created_at timestamp(3) not null default current_timestamp(3),
  index metric_samples_run_time_idx (run_id, simulation_time_ms),
  constraint metric_samples_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
