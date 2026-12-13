# Tasks

Read AGENTS.md and the change artifacts first. For each new behaviour, run only its new test, verify the intended assertion failure and commit RED before implementing the minimum GREEN. Rerun that test and affected regressions, then commit GREEN. Refactor and commit separately only when useful and verified. Use Conventional Commits with accurate AI attribution. Record already-passing regression checks honestly. Mark each item complete only after verification.

Use Vitest unit tests under each workspace's `tests/unit/`. Run the integration files below from `apps/api/tests/integration/` against the migrated, guarded PostgreSQL test database. Isolate fixtures by unique identifiers and clean them up even on failure.

## 1. Public search route (EVT-01, EVT-02)

- [x] 1.1 Drive `GET /api/events/search` with Supertest in `event-routes.test.ts`. Show that the configured API treats `search` as a malformed ID, then share the existing list route before `/:id`. Verify anonymous listing without auth settings, parity for existing filters, valid UUID lookup and unchanged rejection of other malformed IDs.
- [x] 1.2 Verify both paths with empty results, missing storage (`503 EVENTS_UNAVAILABLE`), sold-out and deleted fixtures, started events with and without `includePast=true`, and equal start times ordered by UUID. Assert unchanged inventory and public DTOs.
- [x] 1.3 Document the public paths and existing shared parameters in `docs/openapi.yaml` and README. Compare response examples and errors with the routing tests.

## 2. Name and venue (EVT-09, EVT-11)

- [x] 2.1 Extend the service-owned `EventFilter` type for compilable tests. In `event-store.test.ts` drive name matching with mixed case, literal `%` and controls matching only venue or code. Verify exact result IDs after adding the name predicate to `PrismaEvents.list`.
- [x] 2.2 Drive venue matching separately in the same suite with literal `_` and `!`. Verify that name, venue, category and the grouped `q` alternatives intersect. Check filter forwarding with the fake repository in `packages/services/tests/unit/events.test.ts`.
- [x] 2.3 In `packages/contracts/tests/unit/events.test.ts` drive the two field validators incrementally. Verify trimming, blank inputs, Unicode boundaries at 160/161 and 200/201, NUL, repeated keys and unchanged blank `q` handling.
- [ ] 2.4 Exercise both URLs in `event-routes.test.ts` with encoded literal text and invalid or repeated fields. Assert identical matches or `400 VALIDATION_ERROR` and unchanged stored rows. Add both fields to OpenAPI and verify the README example against these cases.

## 3. Exact price ranges and combined search (EVT-09 through EVT-11)

- [ ] 3.1 Extend `EventFilter` with optional decimal strings. Drive the lower and upper predicates separately in `event-store.test.ts`. Verify zero, equality, one-sided filters, adjacent cents and the `9.99` to `10.00` boundary against real stored prices.
- [ ] 3.2 Drive price parsing in the contract unit suite. Verify canonical strings for zero, whole and fractional amounts. Reject blanks, negative values, excess precision, exponents, redundant leading zeros, trailing dots, non-finite values and duplicate inputs.
- [ ] 3.3 Drive the range check in the same unit suite. Verify equal bounds with different scales, reversed ranges, single bounds and adjacent cents beyond safe integer precision without rounding.
- [ ] 3.4 Verify both routes with Supertest using all filters together, event-code `q`, equal instants at different offsets, events failing one condition each and an empty intersection. Check invalid price, category, timestamp, reversed ranges, unknown parameters and invalid `includePast` return `400` without state changes.
- [ ] 3.5 In `event-store.test.ts` hold an uncommitted price change on an independent connection. After confirming lock acquisition, verify a bounded filtered read completes against the committed price before releasing the writer. Roll back in cleanup and verify unchanged price and seats.
- [ ] 3.6 Document shared price parameters, combined filters and inclusive ranges in OpenAPI and README. Check the example query, including encoded offsets, against both HTTP paths.

## 4. Integrated verification

- [ ] 4.1 Run `pnpm exec vitest run --project unit packages/contracts/tests/unit packages/services/tests/unit apps/api/tests/unit` and `pnpm exec vitest run --project integration apps/api/tests/integration/event-store.test.ts apps/api/tests/integration/event-routes.test.ts apps/api/tests/integration/events.test.ts`. Record actual results and any gaps against EVT-01, EVT-02 and EVT-09 through EVT-11.
- [ ] 4.2 Verify affected code with `pnpm --filter api lint`, `pnpm exec eslint packages`, `pnpm --filter api check-types`, `pnpm exec tsc --noEmit`, scoped Prettier checks and `pnpm --filter api build`. Run `openspec validate implement-event-search --strict`. Record outcomes in `docs/event-search-verification.md` and check Git history for genuine TDD commits and attribution. Preserve complete permitted AI exports in `prompts/` and report pending sessions.
