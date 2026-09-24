create table if not exists comparison_runs (
  id uuid primary key,
  scenario_key text not null,
  seed text not null,
  workload_hash text not null,
  algorithm_keys text[] not null,
  status text not null check (status in ('pending', 'running', 'completed', 'stopped', 'failed')),
  config_json jsonb not null default '{}'::jsonb,
  summary_json jsonb,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

alter table experiment_runs add column if not exists comparison_id uuid references comparison_runs(id) on delete set null;
create index if not exists experiment_runs_comparison_idx on experiment_runs (comparison_id);
create index if not exists comparison_runs_created_at_idx on comparison_runs (created_at desc);
