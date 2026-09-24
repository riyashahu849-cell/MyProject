create table if not exists experiment_runs (
  id uuid primary key,
  name text not null,
  algorithm_key text not null,
  scenario_key text not null,
  runtime_mode text not null check (runtime_mode in ('virtual', 'http')),
  seed text not null,
  status text not null check (status in ('pending', 'running', 'completed', 'stopped', 'failed', 'interrupted')),
  manifest_hash text not null,
  config_json jsonb not null default '{}'::jsonb,
  summary_json jsonb,
  app_version text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists experiment_runs_created_at_idx on experiment_runs (created_at desc);
create index if not exists experiment_runs_algorithm_idx on experiment_runs (algorithm_key, scenario_key);
create index if not exists experiment_runs_status_idx on experiment_runs (status);
