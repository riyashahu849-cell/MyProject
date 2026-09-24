create table if not exists servers (
  id text primary key,
  name text not null,
  host text not null default '127.0.0.1' check (host in ('127.0.0.1', 'localhost', '::1')),
  port integer not null check (port between 1024 and 65535),
  weight numeric(8, 2) not null default 1 check (weight > 0),
  capacity integer not null default 1 check (capacity > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
