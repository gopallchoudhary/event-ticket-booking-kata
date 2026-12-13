# API and database foundation verification

At 1fe21b0 a clean local checkout installed from the frozen lockfile and generated the client. Both fresh PostgreSQL 17 projects applied nine migrations. I inserted a marker user on each isolated target and repeated deployment. All 40 snapshot rows matched across targets and replays, covering successful migration names and checksums, public constraints, index definitions and the retained marker.

## CI order and built API

The clean checkout at 43abb9f passed frozen installation, credential-free generation, formatting, lint, type checks, both builds, unit tests and V8 unit coverage before adding the test file. Guarded deployment then succeeded and the uncached integration command passed twice with 19 tests per run. The built API resolved the workspace client and returned health 200 in both modes. Readiness returned 503 without configuration and 200 with migrated storage.

A separate built-process exercise stopped and restarted the isolated test container. Readiness changed from 200 to 503 to 200 while health stayed at 200. The database reported zero remaining application connections after teardown.
