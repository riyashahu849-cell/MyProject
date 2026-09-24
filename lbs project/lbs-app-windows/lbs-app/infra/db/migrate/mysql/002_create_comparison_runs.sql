create table if not exists comparison_runs (
  id char(36) character set ascii collate ascii_bin primary key,
  scenario_key varchar(80) not null,
  seed varchar(255) not null,
  workload_hash varchar(255) not null,
  algorithm_keys json not null,
  status varchar(24) not null,
  config_json json not null,
  summary_json json,
  started_at timestamp(3) not null default current_timestamp(3),
  ended_at timestamp(3) null,
  created_at timestamp(3) not null default current_timestamp(3),
  index comparison_runs_created_at_idx (created_at),
  constraint comparison_runs_status_check check (status in ('pending', 'running', 'completed', 'stopped', 'failed'))
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
