# API and database foundation verification

At 1fe21b0 a clean local checkout installed from the frozen lockfile and generated the client. Both fresh PostgreSQL 17 projects applied nine migrations. I inserted a marker user on each isolated target and repeated deployment. All 40 snapshot rows matched across targets and replays, covering successful migration names and checksums, public constraints, index definitions and the retained marker.

## CI order and built API

The clean checkout at 43abb9f passed frozen installation, credential-free generation, formatting, lint, type checks, both builds, unit tests and V8 unit coverage before adding the test file. Guarded deployment then succeeded and the uncached integration command passed twice with 19 tests per run. The built API resolved the workspace client and returned health 200 in both modes. Readiness returned 503 without configuration and 200 with migrated storage.

A separate built-process exercise stopped and restarted the isolated test container. Readiness changed from 200 to 503 to 200 while health stayed at 200. The database reported zero remaining application connections after teardown.

## Final checks

The verification checkout advanced to a90cdf3 for the additional test cases. Formatting, lint, type checks, 65 unit tests with V8, guarded deployment and two consecutive runs of 21 integration tests passed locally. Builds and generation passed before the test-only additions. GitHub-hosted execution remains unverified.

| V8 scope                                | Lines  | Functions | Branches |
| --------------------------------------- | ------ | --------- | -------- |
| Unit only, as run in CI                 | 77.77% | 70%       | 78.18%   |
| Unit and integration together, 86 tests | 96.96% | 96.66%    | 96.36%   |

Reproduce the second row with `pnpm exec vitest run --project unit --project integration --coverage --coverage.reportsDirectory=coverage/combined` after test migration. Coverage includes backend workspace source files. The disconnect rejection and error handling after headers have been sent remain uncovered.

Separate disposable checks confirmed nonzero exits for a wrong endpoint, empty integration selection, broken assertion and failed deployment. The last case ran a deliberately failing SQL migration on a separate database and confirmed one unsuccessful migration in its history. These checks are excluded from passing suite counts.

## Traceability

The pairs below identify failing tests and the following passing implementation commits. Later verification expands coverage of existing behavior.

| Requirement      | Tasks                  | RED → GREEN                                                                                   | Evidence                                                                     |
| ---------------- | ---------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| ENV-07           | 1.2–1.4                | d046ec5 → 01aad89, 47a89c3 → 65de442                                                          | Local isolation, encoding and private production validation                  |
| WS-05, VERIFY-07 | 1.1, 2.2, 3.1–3.2, 6.1 | f8abade, c04050a, 85c5086, 9f6412c                                                            | Tooling, workflow, generation, deployment and clean build                    |
| WS-06            | 2.1–2.3, 3.5, 4.7      | 34b678c → ed63c12, e226cf6 → 69ee5c6, 0695d96 → c5a8dc9                                       | Identity checks, linked fixture cleanup and sentinel isolation               |
| DATA-01          | 3.1, 3.4, 4.1, 4.4     | 85c5086 → fc3c91b                                                                             | Catalog, restrictive links and cross-connection reads at dda4b87 and 23e9428 |
| DATA-02          | 3.3–3.4                | ee9b113 → df6e511, 9c286be → 6ed1fcb                                                          | Roles, unique email and independent sessions                                 |
| DATA-03          | 4.1–4.2                | d4e684b → 31ca80b, 745e923 → 7aa9b4f                                                          | Categories, reserved codes, inventory and listing index                      |
| DATA-04          | 4.3, 4.5               | b36ab21 → 2534eda, dc843d1 → 369836d                                                          | Exact decimal checks and preserved snapshots                                 |
| DATA-05          | 4.4                    | e043d27 → e8303aa                                                                             | Quantity, cancellation state and ownership references                        |
| DATA-06          | 4.6                    | 7d3e798 → 90c6587                                                                             | Independent transactions and observed lock contention                        |
| HTTP-01          | 5.1                    | 1fe21b0 → 55fdfb1                                                                             | Anonymous liveness                                                           |
| HTTP-02          | 5.2–5.4                | 21dae0c → 265a97f, c8aba2e → c3420ae, dabb258 → 0ae5c8a, 7cba2d7 → cf8a3c2, 11411c4 → d7f9293 | Probe deadline, storage, HTTP and recovery                                   |
| HTTP-03          | 5.5–5.6                | 2f9ce79 → 57a124e, 6fbf99b → a590960, 30ba9d5 → e798a7c                                       | Malformed JSON, missing routes and rejected handlers                         |
