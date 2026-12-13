# Ticket booking verification

Local scoped verification on 2026-12-13 used Vitest 5.1.2 and the migrated, isolated PostgreSQL test database. The totals include dependent regression suites.

| Scope                                                      | Files passed | Tests passed | Failed |
| ---------------------------------------------------------- | -----------: | -----------: | -----: |
| Contracts, services, repository retry policy and API units |           16 |          116 |      0 |
| Booking, event and authentication integration              |            7 |           71 |      0 |

Run from the workspace root with the test database available.

```sh
pnpm exec vitest run --project unit packages/contracts/tests/unit packages/services/tests/unit packages/repositories/tests/unit apps/api/tests/unit
pnpm exec vitest run --project integration apps/api/tests/integration/booking-store.test.ts apps/api/tests/integration/booking-routes.test.ts apps/api/tests/integration/bookings.test.ts apps/api/tests/integration/event-store.test.ts apps/api/tests/integration/event-routes.test.ts apps/api/tests/integration/auth.test.ts apps/api/tests/integration/auth-store.test.ts
```

## Behaviour and RED → GREEN commits

| Requirement     | Observed evidence                                                                                                                                                                                 | Commits                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| BOOK-01, EVT-08 | Browser preflight allows the key on event routes only. CSRF and expired or revoked access are rejected. Both roles book for themselves. Admin route regressions passed.                           | e1dedf3 → ad8bc96, cc21cdb → 40624b0, 271fd52 → 7c31af9                    |
| BOOK-02         | Strict quantity and UUID parsing, key boundaries, duplicate headers, malformed JSON, media type and owner injection checks passed.                                                                | d935b5a → 059c2f0, ae4c9f1 → 0a8acb6, 28e81dc → fdcaf8a                    |
| BOOK-03         | Exact cents including large amounts, free tickets, strict DTO, owner forwarding and stored sellout passed.                                                                                        | 3576bb1 → b8f2a5e, 891984d → 2ce3638, bc530a8 → e656fdd, 269f2e4 → d17e717 |
| BOOK-04         | Unit equality boundary and a database wait across a revised start rejected late allocations. Missing, deleted and insufficient inventory attempts preserved state.                                | 482e215 → 5099a54, regressions ce461fa and 5ebdaca                         |
| BOOK-05         | Replays after sellout, start, price change or seeded cancellation retained original identity and prices. A changed request conflicted.                                                            | e9439a2 → 516bbba, 6763d27 → 958fb50                                       |
| BOOK-06         | Blocked same-event requests rechecked the key. Cross-event contenders rolled back the losing deduction or succeeded when the rival aborted. HTTP contenders returned 201 and 200 for one booking. | 968c35b → 4b3504e, 19d0bdf → 5a11b1a, 5af1bf0 → d534588                    |
| BOOK-07         | Foreign key failure after deduction rolled back. Confirmed aborts have bounded retries. A real lock timeout released without a booking and the subsequent request succeeded.                      | ad41f25 regression, 595bbd2 → c29c03f, a33e9e1 → 03b7561                   |

## Contention observations

Separate database connections held an event or an uncommitted unique key while tests checked PostgreSQL blocking relationships. Tests verified availability against the sum of confirmed quantities after release.

- Four seats and two groups of three produced one success and one remaining seat. Two groups of two both succeeded (fd2f59e).
- Twenty one-ticket requests produced ten confirmations and ten shortages (b24d528). The first run observed an unexpected unavailable result. The original observer could miss exactly two waiters, so the corrected barrier waits for at least two. No timeout counts as a shortage.
- Both orders of price edits, capacity increases and restricted deletion passed (8caf5a5, 4b7cafa). The original observer missed blocking with a cached activity snapshot. The revised observer checks live lock waits. Repricing preserved the exact old or new total, additions left five of seven available, and deletion and confirmation could not both win.
- The initial rollback assertion looked for SQLSTATE in the wrong Prisma field. The corrected test checks the nested driver cause for 23503 and the specific booking owner constraint.

## Limits

The timeout is exercised on PostgreSQL. Deadlock and serialization error classification use isolated writer failures. The lost-response case repeats a committed request without relying on its first response. The HTTP 500 mapping uses an injected exception. The cancelled replay uses seeded state. Full backend completion, comprehensive coverage, browser E2E and hosted CI remain outside these scoped results.

## Quality checks

API and package ESLint, API and root TypeScript checks, scoped Prettier, API production build and strict OpenSpec validation passed locally. Initial checks identified two missing Express Router return annotations, an error cause that needed preserving and a preflight test formatting issue. These were corrected. The API and repository fixes are in c6aead8. The implementation commits were checked for Codex attribution. The active session's complete export is pending.
