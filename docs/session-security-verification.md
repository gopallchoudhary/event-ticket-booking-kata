# Session security and web authentication verification

Clean-checkout verification on `c351f8f` passed the full verification sequence using Node.js 24, pnpm 11.25.0, Turborepo 2.11.14, Playwright 1.66.0 Chromium headless shell, and an isolated PostgreSQL 17 container (`tickets_test` on `127.0.0.1:55433`).

## CI order and coverage

Before database setup, the clean checkout passed `pnpm install --frozen-lockfile`, `pnpm db:generate`, `pnpm format:check`, `pnpm lint`, `pnpm check-types`, `pnpm build`, `pnpm test:coverage` (11 files, 105 unit tests), `pnpm test:component` (4 files, 10 component tests), and a static secret scan of `apps/web/dist/assets/*` (0 matches).

In the local workspace, an untracked IDE runtime hook file at `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` causes `pnpm format:check` to fail locally because Prettier ignores only the root `.gitignore` and `.prettierignore`; all tracked files and clean checkouts pass Prettier.

After starting an isolated PostgreSQL 17 instance (`SELECT current_database()` = `tickets_test`) and deploying migrations with `pnpm db:migrate:test`, two consecutive runs of `pnpm test:integration` passed with 10 files and 48 tests each, combined backend V8 coverage passed with 21 files and 153 tests, and Playwright `pnpm test:e2e` passed 3 end-to-end journeys in `13.2s`.

| V8 scope                                  | Statements | Branches | Functions | Lines  |
| ----------------------------------------- | ---------- | -------- | --------- | ------ |
| Unit only, as run in CI (105 tests)       | 47.69%     | 51.01%   | 42.59%    | 47.21% |
| Unit and integration together (153 tests) | 96.74%     | 92.42%   | 99.07%    | 97.94% |

Reproduce the second row with `pnpm exec vitest run --project unit --project integration --coverage --coverage.reportsDirectory=coverage/combined` after `pnpm db:migrate:test`.

### Coverage gaps and unrun checks

- Backend V8 coverage excludes `apps/web/src/**`; frontend web configuration and React authentication flows are covered by Vitest unit (`12` tests), React Testing Library component (`10` tests), and Playwright browser E2E (`3` journeys) suites.
- Uncovered backend branches observed in the combined V8 report: `apps/api/src/server.ts` (line 29), `apps/api/src/common/errors/http.error.ts` (lines 35-40, 46), `apps/api/src/config/env.ts` (line 9, non-`/src/config/` built-bundle branch exercised unmeasured when spawning `apps/api/dist/index.js`), `apps/api/src/middlewares/auth.middleware.ts` (lines 10-11, 31-32), `apps/api/src/middlewares/error.middleware.ts` (lines 37-38), `apps/api/src/modules/auth/auth.module.ts` (line 19), `apps/api/src/modules/auth/auth.tokens.ts` (line 39), `packages/db/src/index.ts` (line 42), `packages/repositories/src/auth.ts` (lines 64, 81), and `packages/services/src/auth.ts` (line 94).
- Hosted GitHub Actions (`ubuntu-latest`) and Linux execution remain unrun until pushed; Playwright browser E2E (`pnpm test:e2e`) runs locally and remains pending in `.github/workflows/verify.yml`.

## End-to-end browser verification

Running `pnpm test:e2e` (`tests/e2e/auth-session.spec.ts`) against `node apps/api/dist/index.js`, `vite preview` (`http://localhost:5173`), and `tickets_test` verified:

1. Unauthenticated access to `/dashboard` redirects to `/login`; `/register` requires explicit sign-in without auto-login; signing in renders the dashboard and persists `/api/auth/me` across browser reload with HTTP-only `/api` and `/api/auth` cookies and zero tokens in `localStorage`, `sessionStorage`, or `document.cookie`.
2. `USER` access to `/admin` renders `Access denied`, while seeded `ADMIN` login accesses both `/dashboard` and `/admin`.
3. Two open `/dashboard` tabs with `access_token` cleared concurrently invoke `SessionCoordinator.refresh()`, serialize under `navigator.locks("ticket-session-refresh")` so only one `POST /api/auth/refresh` (`200`) executes with zero false reuse revocation (`revokedAt IS NULL`, one retired digest), survive reloads across both tabs, and propagate `Sign out` via `BroadcastChannel("ticket-auth-channel")` so both tabs return to `/login`.

## Traceability

| Requirement | Tasks     | RED -> GREEN / DOCS / CHORE commits                       | Evidence                                                                                                                |
| ----------- | --------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| DATA-02     | 1.1       | `b51d1ff` -> `b795b42`                                    | `"retiredRefreshTokenHashes" text[]`, GIN index, `CHECK` constraint rejecting active hash in retired array              |
| AUTH-08     | 1.2 - 1.4 | `bead166` -> `1b50816`, `f9ee952` -> `ddb9ff2`, `ac5f4b1` | Discriminated rotation (`rotated` / `reused` / `invalid`), multi-step replay & race revocation, Device B preserved      |
| WEB-01      | 2.1 - 2.2 | `d550b14`, `d05232f` -> `024af0d`                         | Public `VITE_API_URL` validation, server-secret rejection, clean `apps/web/dist/assets/*` scan                          |
| WEB-02      | 3.1       | `723e404` -> `9300e87`                                    | Axios `withCredentials: true`, `X-CSRF-Protection: 1` on mutating requests, zero storage tokens                         |
| WEB-03      | 4.1       | `9fe0684` -> `172c0e1`                                    | React Hook Form + `@repo/contracts` validation, pending submit lock, explicit login after register, error clear on edit |
| WEB-04      | 3.1       | `723e404` -> `9300e87`                                    | Per-tab single-flight `401` refresh coalescing, single retry limit, `/auth/` exclusion                                  |
| WEB-05      | 3.2, 5.2  | `7a27f05` -> `e563614`, `506af13` -> `f86b1be`, `c351f8f` | Web Lock refresh serialization, `/api/auth/me` recheck, `BroadcastChannel` refresh/logout sync without tokens           |
| WEB-06      | 4.2, 5.2  | `5e4f6b6` -> `c230d8c`, `c351f8f`                         | `/me` hydration loading indicator, `/login` redirect, `USER` vs `ADMIN` `/admin` gate, cross-tab logout redirect        |
| VERIFY-07   | 5.1, 5.3  | `6cfb0d7`, `docs(auth)` commit                            | Active `pnpm test:component` CI gate, clean-checkout reproduction, combined backend V8 coverage & OpenSpec validation   |
| VERIFY-08   | 5.1 - 5.3 | `6cfb0d7`, `c351f8f`, `docs(auth)` commit                 | Component & Playwright E2E suites verified locally and documented with pending hosted E2E status                        |
