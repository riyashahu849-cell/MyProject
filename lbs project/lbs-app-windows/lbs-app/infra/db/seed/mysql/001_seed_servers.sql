insert into servers (id, name, host, port, weight, capacity, enabled)
values
  ('server-1', 'Atlas', '127.0.0.1', 4101, 1, 2, true),
  ('server-2', 'Beacon', '127.0.0.1', 4102, 2, 2, true),
  ('server-3', 'Comet', '127.0.0.1', 4103, 3, 2, true)
on duplicate key update
  name = values(name),
  host = values(host),
  port = values(port),
  weight = values(weight),
  capacity = values(capacity),
  enabled = values(enabled),
  updated_at = now();
