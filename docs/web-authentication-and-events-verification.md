# Web authentication shell and event catalog verification

Frontend completion checks for `build-web-authentication-and-events` (Change 10) ran locally on 2026-12-13 using Node.js 24, Vitest 5.1.2, Vite 8.4.2, and TypeScript 6.0.3 against isolated React Testing Library / jsdom suites and scoped MSW HTTP boundary handlers.

## Scoped frontend commands and results

All web component and unit checks passed without skipped or relaxed assertions:

| Check                          | Command                                                                                                   | Result                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Web component & RTL suites     | `pnpm test:component`                                                                                     | 8 files, 27 tests passed (0 failed, `12.70s`)                                                     |
| Web configuration unit suite   | `pnpm exec vitest run --project unit apps/web/tests/unit/env.test.ts`                                     | 1 file, 12 tests passed (0 failed, `982ms`)                                                       |
| Web ESLint                     | `pnpm --filter web lint`                                                                                  | Passed (0 errors, 0 warnings)                                                                     |
| Web strict TypeScript          | `pnpm --filter web check-types`                                                                           | Passed                                                                                            |
| Web production bundle          | `pnpm --filter web build`                                                                                 | Passed (`dist/index.html` `0.61 kB`, CSS `54.95 kB`, JS `538.67 kB`, bundled `@fontsource` fonts) |
| Static source & bundle hygiene | PowerShell `Select-String` on `apps/web/src` and `apps/web/dist/assets/*`                                 | 0 `cal.com` or `indigo-` matches in `src`; only client `createWebEnv` key regex in bundle         |
| Changed code & docs formatting | `pnpm exec prettier --check apps/web docs README.md openspec/changes/build-web-authentication-and-events` | Passed (0 issues)                                                                                 |
| OpenSpec strict change check   | `openspec validate "build-web-authentication-and-events" --strict --json`                                 | 1 change passed, 0 failed                                                                         |

Discovered web component files (`apps/web/tests/component/`): `session-coordinator.test.ts` (2 tests), `api-client.test.ts` (3 tests), `auth-forms.test.tsx` (2 tests), `auth-routes.test.tsx` (3 tests), `events-api-queries.test.ts` (5 tests), `events-catalog.test.tsx` (5 tests), `event-detail.test.tsx` (3 tests), and `app-shell-design.test.tsx` (4 tests).

## Requirement traceability and TDD commits

| Requirement | Verified evidence                                                                                                         | RED -> GREEN / CHORE commits                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| WEB-07      | Tailwind v4 `@theme` tokens (`apps/web/DESIGN.md`), weight-600 negative-tracked Inter + JetBrains Mono, zero `indigo-*`   | `2a41a05`, `98a4039`, `399db6a` -> `11d6f19`                           |
| WEB-08      | Extracted `TopNav` (`64px`/`1200px`, `<Link to="/">`, `36px` initials avatar, conditional mobile sheet), `#101010` footer | `01f5341` -> `b960295`                                                 |
| WEVT-01     | Public `/` and `/events` `7/5` hero band, snapshot preview card, ordered `#f5f5f5` event cards, sold-out indication       | `4e38b4e` -> `d895c2e`                                                 |
| WEVT-02     | `nav-pill-group` category tabs, `q`, literal `name`/`venue`, `minPrice`/`maxPrice`, timezone ISO `from`/`to`, URL sync    | `b246c87` -> `16bb13a`                                                 |
| WEVT-03     | `@repo/contracts` `eventListQuery` local rejection of malformed prices, reversed bounds, and oversized text without fetch | `b246c87` -> `16bb13a`                                                 |
| WEVT-04     | Accessible `role="status"` loading skeleton, `Reset filters` empty recovery, `503` retry preserving user inputs           | `4e38b4e` -> `d895c2e`                                                 |
| WEVT-05     | `/events/:id` local UUID gating (`0` requests on malformed IDs), `404` back link, anonymous vs signed-in CTA state        | `89c7b30` -> `c4c2a03`                                                 |
| WEVT-06     | Static Lucide category vectors + pastel pill accents (`#fb923c`, `#ec4899`, `#8b5cf6`, `#34d399`), zero `<img>` uploads   | `fd25811` -> `24f48a1`, `5868bf6` -> `68c8679`, `4e38b4e` -> `d895c2e` |

## Notes and deferred Change 11/12 checks

- **MSW jsdom transport detail:** `jsdom` 31 routes `XMLHttpRequest` through `undici`'s dispatcher, bypassing Node `http.ClientRequest` interception. Scoped test setup in `apps/web/tests/helpers/msw.ts` temporarily sets `axios.defaults.adapter = "fetch"` inside `beforeAll`/`afterAll` for MSW suites while keeping production `createApiClient` and `AxiosAdapter` tests unchanged.
- **Deferred verification (`AGENTS.md` optimization milestones):**
  - Booking checkout UI, My Bookings history/cancellation UI, Admin Event CRUD/add-seats UI, and complete Change 11 frontend suite run remain scoped to `build-web-booking-and-administration` (Change 11).
  - Full-repo test execution, Playwright browser E2E (`pnpm test:e2e`), comprehensive V8 coverage reports, and exported unedited AI histories under `prompts/` remain scoped to `verify-and-prepare-assessment` (Change 12).
