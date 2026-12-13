# Tasks

Read AGENTS.md and all change artifacts before implementation. Each new behaviour gets its own RED commit after running only the new test and confirming its intended failure. Use minimal compilable scaffolding. Implement the smallest GREEN, run the new test and relevant regressions, then commit. Make separate verified REFACTOR commits only where useful. Record already-passing regression cases honestly. Follow Conventional Commits and AI attribution rules. Tick each item only after verification.

Use Vitest under the owning workspace’s `tests/unit/`. Use `apps/api/tests/integration/` for Supertest and repository suites using the existing guarded PostgreSQL fixtures, production migrations, separate connections and deterministic cleanup. Keep the API route unmounted until its transaction, safeguards and retry behaviour are ready.

## 1. Booking inputs and monetary contract

- [x] 1.1 BOOK-02 — Drive a strict request schema in `packages/contracts/tests/unit/bookings.test.ts`. Verify the UUID rule and canonical case, integer limits 1 and 2147483647, invalid types, overflows and rejection of extra ownership, price and status fields.
- [x] 1.2 BOOK-02 — Drive key validation separately. Verify missing, blank, internal whitespace, comma, duplicate representations, non-ASCII, 1/128/129 characters and case preservation. Document the mandatory client key and one-key-per-intention rule in the OpenAPI parameter definition.
- [ ] 1.3 BOOK-03 — Drive a pure service-layer amount calculation with unit tests for zero, four at 19.99, decimal padding and totals beyond safe integer cents. Verify exact two-place strings without floating-point arithmetic.
- [ ] 1.4 BOOK-03/05 — Drive the public booking DTO for confirmed and cancelled snapshots. Check field allowlist, timestamps, price strings, status and cancellation time consistency. Document request and response schemas in `docs/openapi.yaml` and compare both example objects with the contracts.

## 2. Application decisions and atomic allocation

- [ ] 2.1 BOOK-03/05 — Define service and repository interfaces and implement the constructor-injected service incrementally in `packages/services`. With a fake repository verify forwarding the authenticated owner, normalized event ID, quantity and key once, returning the created record and propagating business failures.
- [ ] 2.2 BOOK-05 — Drive existing-record classification with the fake. Verify exact replay including CANCELLED history, changed quantity and changed event conflicts, with no second allocation call.
- [ ] 2.3 BOOK-04 — Drive eligibility boundaries with a deterministic decision time. Verify missing/deleted, start just before, equal to and after allocation, shortage versus started precedence and exact capacity. Use the same decision rules for repository outcomes and retain the atomic SQL guard.
- [ ] 2.4 BOOK-03/04 — Drive the concrete repository through `booking-store.test.ts`. Verify the guarded Read Committed operation locks the event, conditionally deducts, inserts and commits with the same allocation time and locked price. Check exact sellout, a free event and stored totals using an independent read. Document the transaction and cutoff in README.
- [ ] 2.5 BOOK-04 — Exercise missing, deleted, started and sold-out rows plus five requested against four. Verify each domain failure and unchanged counts, prices, timestamps and booking rows in PostgreSQL.
- [ ] 2.6 BOOK-07 — Force an actual insert failure after a successful conditional decrement using the booking foreign key or a controlled database error. Verify the intended database cause, full rollback, absence of a consumed key and a successful subsequent allocation.

## 3. Durable retries and transaction recovery

- [ ] 3.1 BOOK-05 — Drive stored lookup by user and exact key before eligibility. Verify final-seat replay after repricing or start, manually seeded cancelled history after deletion, independent owners, distinct keys and a rejected attempt retried after capacity increases. Check the invariant after each trial.
- [ ] 3.2 BOOK-05/06 — Hold a winning same-event transaction open, observe the waiting duplicate, then commit. Drive the post-lock key recheck. Verify one allocation, one replay for identical demand and a conflict for changed quantity, even at zero availability.
- [ ] 3.3 BOOK-05/06 — Force two independently eligible events to compete for the same owner/key. Observe an actual unique-key wait. Verify the losing transaction rolls back its decrement before reading the winner, yields a conflict and leaves both event aggregates correct. Cover the competing writer rolling back too.
- [ ] 3.4 BOOK-07 — Drive bounded retry classification with isolated tests of known aborts, unrelated errors and ambiguous commit failures. Verify at most two attempts, same command, no automatic retry of timeouts and fresh eligibility checks. Document retry and recovery semantics in README.
- [ ] 3.5 BOOK-07 — Exercise a real lock timeout while holding the event on another connection. Verify the sanitized unavailable outcome, zero side effects and that the same request can succeed after releasing the blocker. Check transaction options retain the test-target guard and existing event/auth defaults.

## 4. Contention with bookings and event administration

Use a known blocking transaction or an explicit barrier. Observe the relevant PostgreSQL backend IDs and blocking relationship before releasing a writer. Bound waits and roll back fixtures in cleanup. In every trial compare stored capacity minus the sum of CONFIRMED quantities with actual availability, including the zero-booking case.

- [ ] 4.1 BOOK-06 — Against four seats race two requests for three and separately two for two. Verify one and two successes respectively, only shortage errors for losers, and one and zero remaining.
- [ ] 4.2 BOOK-06 — Compete with twenty distinct single-ticket operations for ten seats under normal test capacity. Verify exactly ten confirmed rows, ten shortages, no timeout counted as a rejection and zero remaining.
- [ ] 4.3 BOOK-04 — Hold the event across its cutoff using a database clock observation and a confirmed waiter. Verify rejection after release and unchanged state. Exercise a committed start revision and verify the revised time governs.
- [ ] 4.4 BOOK-03/06 — Race booking with an admin price update in both orders. Verify the complete old or new price snapshot, exact product and historical values after further edits.
- [ ] 4.5 BOOK-06 — Exercise both orders against `addSeats` and `softDelete` in separate trials. Verify 7 total and 5 available after adding three and booking two from four. Verify deletion wins with no booking or booking wins with deletion rejected and the event still active.

## 5. Authenticated HTTP delivery

- [ ] 5.1 BOOK-01 — Drive the event preflight in `apps/api/tests/unit/event-http.test.ts` and the composed router. Verify credentialed OPTIONS for the exact origin and the three required headers, rejection of other origins and unchanged authentication CORS.
- [ ] 5.2 BOOK-01/07 — Drive route guards and unavailable branches in `booking-routes.test.ts`. Verify CSRF, missing/invalid/expired/revoked sessions including replays, omitted database or auth settings, safe error envelopes and no dispatch on rejection. Keep the four EVT-08 administration routes ADMIN-only.
- [ ] 5.3 BOOK-02 — Drive HTTP validation of UUID, body and raw header multiplicity. Verify 400 and 415 cases, malformed JSON, attempted owner injection, no-store headers and unchanged persisted state. Check errors omit keys, credentials and database details.
- [ ] 5.4 BOOK-01/03 — Wire the booking module, controller and service at the API composition root. Exercise real USER and ADMIN sessions through Supertest. Verify 201, exact owner and snapshot DTO, no-store, one row and one deduction. Preserve public event reads.
- [ ] 5.5 BOOK-04/05/07 — Verify 200 replay after a lost response, 404, each 409, safe 500 and 503 outcomes through the HTTP boundary. Check concurrent same-key responses give one 201 and one 200. Assert persisted state as well as HTTP results.
- [ ] 5.6 BOOK-01 through BOOK-07 — Complete the OpenAPI operation and README examples for booking, retries and failures. Replace stale pending-booking statements, distinguish later cancellation work and compare documented headers, statuses and payloads with the Supertest results.

## 6. Integrated verification

- [ ] 6.1 Run `pnpm exec vitest run --project unit packages/contracts/tests/unit packages/services/tests/unit apps/api/tests/unit`. Run `pnpm exec vitest run --project integration` filtered to booking store/routes, existing booking constraints, event store/routes and authentication suites. Record actual counts, contention evidence and outstanding gaps by requirement in `docs/ticket-booking-verification.md`.
- [ ] 6.2 Verify `pnpm --filter api lint`, `pnpm exec eslint packages`, `pnpm --filter api check-types`, `pnpm exec tsc --noEmit`, Prettier on changed code and documentation, `pnpm --filter api build` and `openspec validate implement-ticket-booking --strict`. Record outcomes and genuine RED/GREEN hashes, verify attribution and preserve complete permitted AI exports under `prompts/` with unfinished sessions explicitly pending.
