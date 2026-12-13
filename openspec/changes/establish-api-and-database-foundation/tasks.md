# Tasks

Read `AGENTS.md` and the change artifacts first. Place every new test in its owning workspace's `tests/unit/` or `tests/integration/` directory. Group by feature. Keep fixtures and helpers under `tests/`.

For each missing behavior within a task, write and run one focused test. Inspect its intended failure and commit RED before changing behavior. Implement the minimum fix, rerun focused and relevant regression tests and commit GREEN. Commit a verified refactor separately only when useful. Do not prewrite a group of tests. Use catalog assertions to drive missing database structure on a reachable target. A broken import, absent client, connection failure or unavailable tool is never RED evidence. Mechanical installation and configuration need no artificial failures.

Check status, staged and unstaged diffs before each commit. Stage only related files. Follow Conventional Commits, accurate AI assistance, two blank lines and co-author trailers. Verify with `git log -1 --format=%B`. Check each task only after its verification succeeds.

## 1. Database tooling and configuration (WS-05, ENV-07)

- [x] 1.1 Inspect compatible Prisma CLI, client and PostgreSQL adapter dependencies and package build requirements. Set up the private database workspace, schema location and generated output exclusions. Verify frozen installation and schema validation without developer credentials. Record the selected versions and generation prerequisites.
- [x] 1.2 Drive local credential selection with a failing test using conflicting development, test and ambient values. Check the selected database, role, port and encoded password with synthetic inputs. Verify blank or missing local settings never fall back to another target.
- [x] 1.3 Test production process-only URL validation, absent configuration and malformed input separately. Confirm invalid input fails privately before app creation. Rerun all existing environment tests, including the exact two-field result and clean startup.
- [x] 1.4 Document file-scoped settings, process-only production configuration and missing-value behavior. Verify the examples contain no usable secrets and no database setting is forwarded to the browser.

## 2. Guarded database commands (WS-05, WS-06)

- [x] 2.1 Test the migration command's target selection and refusal path before invoking Prisma. Verify an absent test credential, unexpected endpoint, wrong role, database or schema and failed identity query each prevent mutation. Use injected boundaries for these unit checks.
- [x] 2.2 Wire explicit development and test commands to a single migration directory. Verify both selected identities read-only against isolated Compose projects and confirm an invalid selection exits nonzero without printing credentials. Document the commands and keep real configuration untracked.
- [x] 2.3 Prepare a test harness with real PostgreSQL connections, per-run identifiers and guaranteed teardown. Rehearse the identity preflight read-only against the test target and a disposable mismatched target. Keep mutation disabled until identity is confirmed.

## 3. First migration and CI activation (DATA-01, DATA-02, WS-05, WS-06, VERIFY-07)

- [x] 3.1 On a reachable clean test database, drive the users table from a failing catalog assertion for its required columns, key and types. Use a parameterized catalog query independent of generated model types. With this first integration test, require guarded migration replay followed by integration checks in CI, including when the migration history is initially empty. Verify RED reaches the assertion. Apply the minimal migration, generate the client and prove a real write and independent read with an offset timestamp.
- [ ] 3.2 Complete credential-free client generation and CI sequencing. Verify a clean install generates before lint, types and build, runs unit coverage before database setup and applies migrations before uncached integration checks. Verify the built API can resolve the client. Update the README commands and pending suite labels.
- [x] 3.3 Test the default user role, explicit administrator role and rejection of unsupported values. Verify case and space variants collide on email insert and update with unchanged stored records.
- [x] 3.4 Drive session persistence with two sessions for one user. Verify unique refresh hashes, nullable revocation, required expiry, reference integrity and rejection of parent deletion. Inspect the session ownership index and hash-only credential columns.
- [x] 3.5 Test the fixture cleanup transaction against two runs and an unrelated sentinel. Verify success and failed-assertion teardown preserve unrelated data. Confirm a mismatched connected identity aborts before deletion. Document fixture ownership and cleanup limits.

## 4. Event and booking storage (DATA-01, DATA-03 through DATA-06)

- [x] 4.1 Drive the event columns and category restrictions with catalog and round-trip checks. Verify all five categories and reject an unsupported value. Test normalized code uniqueness for creation and update, including a soft-deleted original.
- [x] 4.2 Drive inventory constraints with valid zero and full availability plus negative and over-capacity writes. Verify rejection leaves the original counts unchanged. Inspect the active event listing index and ordering columns.
- [x] 4.3 Test event prices of zero and 19.99. Drive rejection of negative, non-finite and excess-scale amounts through real PostgreSQL writes. Confirm 1.005 cannot become a rounded persisted value.
- [x] 4.4 Drive bookings with UUID links, timestamps, required key and integer quantity. Verify missing parents, zero and negative tickets fail. Test both allowed statuses, unknown status and each invalid cancellation timestamp combination. Verify history and event-status indexes.
- [x] 4.5 Drive both snapshot amount checks and the exact total equation. Verify three tickets at 19.99 persist 59.97, an incorrect total fails, and changing the event price or soft-deleting an event with cancelled history preserves the booking values.
- [x] 4.6 Drive per-user key uniqueness across events and cancelled records. Prove separate users or different keys can persist independently. Use independent connections, observed lock contention and bounded teardown to verify only one duplicate insert commits.
- [x] 4.7 Extend guarded cleanup to all four tables and verify child-first deletion with unrelated linked rows intact. Document the schema and integrity boundaries. Replay the history twice on fresh disposable development and test targets, comparing checksums, constraints, indexes and retained fixtures.

## 5. API probes and error handling (HTTP-01 through HTTP-03, ENV-07)

- [x] 5.1 Drive anonymous health using Supertest against the existing app. Verify exact 200 JSON without storage access or cookies. Preserve the startup order tests using an Express observation that supports route registration.
- [x] 5.2 Drive unavailable readiness in service unit tests with absent configuration, rejected access and controlled timeout, one case at a time. Verify the two-second budget, subsequent recovery and no cached success.
- [x] 5.3 Implement the service-owned probe port using the real injected client. Verify empty migrated tables succeed, incomplete or inaccessible storage fails, and a read-only check changes no records. Confirm connection and query limits release resources after failure.
- [ ] 5.4 Wire the controller, service and repository classes at API startup. Test anonymous readiness with Supertest for 200, 503, cache prevention and safe bodies. Verify clean startup, continued liveness during a real outage, recovery on the next successful probe and teardown without leaked connections.
- [ ] 5.5 Drive malformed JSON, unknown API paths and unexpected rejected handlers separately. Verify 400, 404 and 500 response codes and envelopes, unchanged state before dispatch, no leaked markers in output and continued health.
- [ ] 5.6 Document the probe and error contracts in OpenAPI and README. Compare documented responses to Supertest results and exercise both endpoints on the built app with and without the configured database.

## 6. Final verification (WS-05, WS-06, VERIFY-07)

- [ ] 6.1 Reproduce the CI sequence from a clean checkout. Run frozen installation, generation, formatting check, lint, type checks, builds, unit tests and V8 coverage, followed by guarded test migration and integration tests twice. Verify a wrong target, failed migration, empty suite and broken assertion each fail in disposable checks. Record actual local results and any unverified hosted checks.
- [ ] 6.2 Run strict OpenSpec validation and review the full change against every scenario. Verify RED/GREEN ordering, commit attribution, recorded hashes, no tracked credentials or generated output, and faithful AI histories or explicit pending exports. Update the AI usage record with actual assistance.

## Workflow follow-up

- Review the implementation and evidence before archiving the change through OpenSpec.
