# Tasks

Read AGENTS.md and this change's proposal, specs and design before implementation. For each behavioural increment, run only the new test, inspect the intended failure and commit RED before writing the minimum GREEN. Rerun the test and relevant regressions, then commit GREEN. Make separate verified REFACTOR commits only for meaningful improvements. Record already-passing regressions honestly. Use Conventional Commits and the required AI attribution. Check off a task only after verification.

Use Vitest in the owning workspace's `tests/unit/` and fake repository ports for service tests. Use Supertest and real PostgreSQL with the production migrations for integration suites under `apps/api/tests/integration/`. Reuse the guarded booking fixtures, unique records and guaranteed cleanup. No infrastructure or migration task is required.

## 1. Owner history and current eligibility

- [x] 1.1 MGMT-02 — Drive the strict history envelope and event summary in `packages/contracts/tests/unit/`. Verify an empty array, both statuses, UTC times, exact price strings and matching event IDs. Reject leaked keys, private fields, invalid cancellation timestamps and absent eligibility. Keep the existing creation DTO tests green.
- [x] 1.2 MGMT-03 — Drive the pure eligibility rule in `packages/services/tests/unit/` at one millisecond before start, equality and after. Verify cancelled and deleted cases are false, a sold-out future booking is eligible and a revised start replaces the previous cutoff.
- [x] 1.3 MGMT-01/02/03 — Define the focused history port and service interface. Test the service class with a fake. Verify only the authenticated owner is requested, all rows share one decision time, public fields preserve history and a storage failure cannot become an empty list.
- [x] 1.4 MGMT-02 — Drive the concrete owner-filtered history query against PostgreSQL. Verify empty results, interleaved owners, both statuses, past events and tied bookedAt values ordered by descending UUID. Check no writes and no wait on a competing inventory row lock.
- [x] 1.5 MGMT-02/03 — Reprice, rename, move and reschedule an event after a real booking. Verify the revised summary and eligibility, original amounts and timestamps. Check cancelled history survives soft deletion. Document the response schema and example in `docs/openapi.yaml`.

## 2. Private history endpoint

- [x] 2.1 MGMT-01 — Drive the dedicated `/api/bookings` mount, exact-origin credentialed CORS, no-store and active-session guards for GET. Check missing, expired, revoked and forged access via Supertest. Verify the existing event creation and ticket booking paths still resolve.
- [x] 2.2 MGMT-01/02/03 — Wire `GET /api/bookings/me` through the controller, service and repository. Test USER and ADMIN isolation, empty and populated 200 responses, no CSRF requirement on GET and 400 on injected query fields. Compare returned IDs and amounts with persisted rows.
- [x] 2.3 MGMT-07 — Drive missing storage, missing authentication configuration and unavailable storage handling on the new prefix. Assert sanitized 503 responses, no data or diagnostic leaks and working health probes. Verify the README and OpenAPI GET examples against the passing responses.

## 3. Owner cancellation and rollback

- [x] 3.1 MGMT-04/05 — Drive UUID validation, strict empty query and cancellation input contracts. Test canonical case, bodyless and empty-object requests, malformed IDs and rejected quantity, status, owner and event fields.
- [x] 3.2 MGMT-01/04/05 — Use a fake cancellation port to verify the service sends only the trusted owner and booking IDs once. Verify missing, already-cancelled and started outcomes and that an updated booking is returned without a separate service-level seat write.
- [x] 3.3 MGMT-01 — Drive an owner-scoped booking locator in the real repository. Verify missing and foreign UUIDs have the same outcome for both roles, even on cancelled records. Check persisted booking, timestamps and inventory remain unchanged.
- [x] 3.4 MGMT-04 — Drive the event-first locked transaction and conditional CONFIRMED transition. From six seats with one available and bookings of three and two, cancel three. Verify four available, six total, exactly one cancellation time, unchanged original key and amounts, and no change to the second booking.
- [x] 3.5 MGMT-03/05 — Verify a started event rejects a confirmed cancellation, a repeat preserves the first timestamp, and the repeat conflict takes precedence after start or deletion. Assert no extra release and document the cutoff and lock order in README.
- [x] 3.6 MGMT-07 — Force a real `valid_inventory` failure during restoration using the transaction-local fixture described in design.md. Assert the intended constraint cause, rollback of status, timestamp and inventory, and a subsequent successful retry.
- [x] 3.7 MGMT-07 — Reuse the bounded booking retry policy. Verify one fresh transaction only on a confirmed retryable abort, no replay on ambiguous errors and recovery after a real lock timeout. Rerun creation retry regressions if shared logic moves.

## 4. Controlled concurrency and creation compatibility

Use independent connections, a known blocker and observed PostgreSQL waits with bounded deadlines. Release blockers in cleanup. Verify persisted statuses, timestamps and `seatsAvailable = totalSeats - sum(confirmed tickets)` after each trial. A simultaneous promise launch alone is insufficient evidence.

- [x] 4.1 MGMT-03 — Exercise a wait spanning the cutoff separately for an event lock and a booking lock. Verify a fresh database time rejects late attempts and both rows remain unchanged by the cancellation. Test earlier and later committed schedule changes against stale history hints.
- [x] 4.2 MGMT-06 — Overlap two owner cancellations of the same booking. Confirm one transition, one repeat conflict and one restoration. Also cancel two distinct bookings for one event concurrently and verify both quantities return.
- [x] 4.3 MGMT-06 — Race a two-ticket cancellation against a two-ticket purchase on a sold-out four-seat event in both orders. Verify shortage then two available, or successful rebooking with zero available.
- [x] 4.4 MGMT-06 — Exercise both orders of adding three seats and cancelling two from a sold-out four-seat event. Verify seven total and five available. Race deletion with the final cancellation separately and check EVT-07 plus retained history.
- [x] 4.5 MGMT-04/05 — Use actual cancellation instead of relying solely on the seeded replay fixture. Verify BOOK-05 before and after event soft deletion, including a changed-payload conflict and no new deduction. Retain the original creation tests.

## 5. Cancellation endpoint and documentation

- [x] 5.1 MGMT-01/05 — Drive `POST /api/bookings/:id/cancel` preflight, browser proof, session guards and validation with Supertest. Check 401, 403, 400, 415, no-store and the same 404 body for missing and foreign bookings including an ADMIN caller. Verify no rejected request writes.
- [x] 5.2 MGMT-04/05 — Wire the authenticated cancellation handler. Verify bodyless POST and `{}` on separate bookings without a key, exact 200 BOOK-03 snapshots, subsequent history, 409 on repeat and 409 on a started event. Verify both roles can cancel their own bookings.
- [x] 5.3 MGMT-06/07 — Prove overlapping HTTP requests produce one 200 and one 409. Exercise safe 500 and 503 mappings, then treat a successful response as lost and reconcile using history and a repeat request. Verify persisted quantities and the original cancellation time.
- [x] 5.4 MGMT-01 through MGMT-07 — Complete README and OpenAPI request, response and error examples for cancellation, including browser headers, privacy and stale hints. Replace stale pending-backend statements. Compare examples to Supertest payloads and keep the booking creation key requirement distinct.

## 6. Change 09 backend completion

- [x] 6.1 Run the complete backend unit suite with `pnpm exec vitest run --project unit apps/api/tests/unit packages` and all database integration tests with `pnpm test:integration` on the isolated migrated target. Confirm every backend suite is discovered. Record actual commands, file/test counts, failure fixes, controlled race outcomes and gaps by requirement in `docs/booking-management-verification.md`.
- [x] 6.2 Verify `pnpm --filter api lint`, `pnpm exec eslint packages`, `pnpm --filter api check-types`, `pnpm exec tsc --noEmit`, Prettier on changed code and documentation, `pnpm --filter api build` and `openspec validate implement-booking-management --strict`. Record outcomes, verify RED/GREEN order and co-authorship, and preserve complete permitted AI exports in `prompts/` with unfinished sessions reported as pending. Leave comprehensive coverage and browser journeys to final verification.
