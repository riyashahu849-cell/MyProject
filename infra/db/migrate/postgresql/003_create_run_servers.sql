create table if not exists run_servers (
  run_id uuid not null references experiment_runs(id) on delete cascade,
  server_key text not null,
  name text not null,
  host text,
  port integer,
  weight numeric(8, 2) not null check (weight > 0),
  capacity integer not null check (capacity > 0),
  initial_health text not null,
  enabled boolean not null default true,
  primary key (run_id, server_key)
);
