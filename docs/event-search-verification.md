# Event search verification

Scoped local checks on 2026-12-13 at `d53d9c2` used Vitest 5.1.2 and the isolated PostgreSQL test database.

| Scope                                             | Files passed | Tests passed | Failed |
| ------------------------------------------------- | -----------: | -----------: | -----: |
| Contracts, services and API unit tests            |           13 |          107 |      0 |
| Event repository, routes and database integration |            3 |           19 |      0 |

These counts include existing regressions. Run from the repository root with the migrated test database available.

```sh
pnpm exec vitest run --project unit packages/contracts/tests/unit packages/services/tests/unit apps/api/tests/unit
pnpm exec vitest run --project integration apps/api/tests/integration/event-store.test.ts apps/api/tests/integration/event-routes.test.ts apps/api/tests/integration/events.test.ts
```

## Behaviour and evidence

| Requirement       | Evidence                                                                                                                                                                                       | RED → GREEN                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| EVT-01 and EVT-02 | Supertest reproduced a 400 on the static path. Both paths now return catalog results without authentication and preserve UUID detail routing, visibility, ordering and missing-storage errors. | `7b4af3f` → `8a4e946`                                                                      |
| EVT-09            | PostgreSQL returned extra rows before each field predicate. Tests isolate literal name and venue substrings and combine them with category and general search.                                 | `fcf8759` → `604fb8e`, `9cc42ce` → `b11134c`                                               |
| EVT-10            | Lower and upper bounds excluded out-of-range prices after each fix. Tests include zero, equal bounds, adjacent cents, equivalent time offsets and empty intersections.                         | `58f8f46` → `50754d0`, `745c37b` → `66bba95`                                               |
| EVT-11            | Contract tests cover Unicode limits, malformed amounts and inverted ranges. HTTP tests confirm invalid requests leave persisted rows unchanged.                                                | `baa22ef` → `9e46e84`, `410b518` → `4aa72c6`, `352e19c` → `efb8977`, `63bdbdc` → `be17685` |

Additional regression commits `b190c1e`, `ccd726e` and `a8ad032` cover both URLs and storage behaviour. An independent writer held an uncommitted event price update while a bounded catalog query read the previous committed row. The row matched the original after rollback.

## Additional checks

API and package lint, API and root type checks, scoped Prettier, API build and strict OpenSpec validation passed. The first type checks reported TS2345 on the price query schema. Sharing a string normalizer resolved the mismatch, and both test groups passed again. The first formatting invocation combined paths into a single argument. Passing separate paths fixed the command.

This check covers event search. Full backend and frontend suites, fresh coverage, browser journeys and hosted CI are outside these results.
