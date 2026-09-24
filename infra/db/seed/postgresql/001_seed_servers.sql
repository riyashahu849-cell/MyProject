insert into servers (id, name, host, port, weight, capacity, enabled)
values
  ('server-1', 'Atlas', '127.0.0.1', 4101, 1, 2, true),
  ('server-2', 'Beacon', '127.0.0.1', 4102, 2, 2, true),
  ('server-3', 'Comet', '127.0.0.1', 4103, 3, 2, true)
on conflict (id) do update set
  name = excluded.name,
  host = excluded.host,
  port = excluded.port,
  weight = excluded.weight,
  capacity = excluded.capacity,
  enabled = excluded.enabled,
  updated_at = now();
