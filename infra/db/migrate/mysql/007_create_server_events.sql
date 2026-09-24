create table if not exists server_events (
  id bigint not null auto_increment primary key,
  run_id char(36) character set ascii collate ascii_bin not null,
  server_key varchar(64) character set ascii collate ascii_bin not null,
  event_type varchar(120) not null,
  simulation_time_ms integer not null,
  details_json json not null,
  created_at timestamp(3) not null default current_timestamp(3),
  index server_events_run_time_idx (run_id, simulation_time_ms),
  constraint server_events_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
