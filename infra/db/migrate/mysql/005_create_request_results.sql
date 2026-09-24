create table if not exists request_results (
  id bigint not null auto_increment primary key,
  run_id char(36) character set ascii collate ascii_bin not null,
  request_id varchar(120) not null,
  sequence_no integer,
  attempt integer not null default 1,
  client_key varchar(120),
  server_key varchar(64) character set ascii collate ascii_bin,
  status varchar(40) not null,
  error_code varchar(120),
  arrived_at_ms integer,
  queued_at_ms integer,
  started_at_ms integer,
  finished_at_ms integer,
  queue_wait_ms integer,
  service_time_ms integer,
  response_time_ms integer,
  created_at timestamp(3) not null default current_timestamp(3),
  index request_results_run_idx (run_id, sequence_no),
  index request_results_server_idx (run_id, server_key),
  constraint request_results_attempt_check check (attempt > 0),
  constraint request_results_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
