create table if not exists run_servers (
  run_id char(36) character set ascii collate ascii_bin not null,
  server_key varchar(64) character set ascii collate ascii_bin not null,
  name varchar(120) not null,
  host varchar(255),
  port integer,
  weight decimal(8, 2) not null,
  capacity integer not null,
  initial_health varchar(24) not null,
  enabled boolean not null default true,
  primary key (run_id, server_key),
  constraint run_servers_weight_check check (weight > 0),
  constraint run_servers_capacity_check check (capacity > 0),
  constraint run_servers_run_fk foreign key (run_id)
    references experiment_runs(id) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
