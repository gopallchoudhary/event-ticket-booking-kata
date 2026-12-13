# API and database foundation verification

At 1fe21b0 a clean local checkout installed from the frozen lockfile and generated the client. Both fresh PostgreSQL 17 projects applied nine migrations. I inserted a marker user on each isolated target and repeated deployment. All 40 snapshot rows matched across targets and replays, covering successful migration names and checksums, public constraints, index definitions and the retained marker.
