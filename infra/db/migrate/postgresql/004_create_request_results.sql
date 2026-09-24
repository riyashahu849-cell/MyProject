create table if not exists request_results (
  id bigserial primary key,
  run_id uuid not null references experiment_runs(id) on delete cascade,
  request_id text not null,
  sequence_no integer,
  attempt integer not null default 1 check (attempt > 0),
  client_key text,
  server_key text,
  status text not null,
  error_code text,
  arrived_at_ms integer,
  queued_at_ms integer,
  started_at_ms integer,
  finished_at_ms integer,
  queue_wait_ms integer,
  service_time_ms integer,
  response_time_ms integer,
  created_at timestamptz not null default now(),
  constraint request_results_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
);

create index if not exists request_results_run_idx on request_results (run_id, sequence_no);
create index if not exists request_results_server_idx on request_results (run_id, server_key);
