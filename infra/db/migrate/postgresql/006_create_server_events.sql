create table if not exists server_events (
  id bigserial primary key,
  run_id uuid not null references experiment_runs(id) on delete cascade,
  server_key text not null,
  event_type text not null,
  simulation_time_ms integer not null,
  details_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint server_events_run_server_fk foreign key (run_id, server_key)
    references run_servers(run_id, server_key) on delete cascade
);

create index if not exists server_events_run_time_idx on server_events (run_id, simulation_time_ms);
