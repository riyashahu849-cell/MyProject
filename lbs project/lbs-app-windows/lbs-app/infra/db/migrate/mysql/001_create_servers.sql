create table if not exists servers (
  id varchar(64) character set ascii collate ascii_bin primary key,
  name varchar(120) not null,
  host varchar(255) not null default '127.0.0.1',
  port integer not null,
  weight decimal(8, 2) not null default 1,
  capacity integer not null default 1,
  enabled boolean not null default true,
  created_at timestamp(3) not null default current_timestamp(3),
  updated_at timestamp(3) not null default current_timestamp(3),
  constraint servers_host_check check (host in ('127.0.0.1', 'localhost', '::1')),
  constraint servers_port_check check (port between 1024 and 65535),
  constraint servers_weight_check check (weight > 0),
  constraint servers_capacity_check check (capacity > 0)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
