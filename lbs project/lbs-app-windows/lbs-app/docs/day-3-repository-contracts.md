# Day 3 MySQL repository contracts

All changing SQL values use `?` placeholders. Repository methods return plain
camelCase domain objects, numbers, booleans, or `null`; they never return raw
mysql2 result tuples or result packets.

| Module | Method | Input | Output / missing-row rule |
|---|---|---|---|
| server | list | none | ordered server objects |
| server | upsert | server object | stored server object |
| run | create | run plus server snapshots | stored run with snapshots |
| run | finalize | id, status, summary | updated run or null |
| run | get | id | run with snapshots or null |
| run | list | bounded limit and offset | newest-first runs |
| run | delete | id | false if missing; throws while active |
| run | markInterrupted | none | IDs changed from pending/running |
| request | insertBatch | run ID and results | inserted count; 0 for [] |
| request | listForRun | run ID | ordered request-result objects |
| metric | insertSamples | run ID and samples | inserted row count; 0 for [] |
| metric | listForRun | run ID | time/server ordered metric objects |
| server event | insertBatch | run ID and events | inserted count; 0 for [] |
| server event | listForRun | run ID | time ordered event objects |
| comparison | create | comparison object | stored comparison |
| comparison | finalize | id, status, summary | updated comparison or null |
| comparison | get | id | comparison or null |

Transaction rule: create(run, servers) stores the run header and every server
snapshot together. Batch writers commit every supplied item together. Any
failure rolls back the uncommitted group, rethrows the error, and releases the
borrowed connection in `finally`.

Safety rule: integration tests reset only `lbs_test_day3`. The development
database name remains `lbs_app`.