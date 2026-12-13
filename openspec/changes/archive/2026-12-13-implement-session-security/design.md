# Design

## Context

`user-authentication` (`AUTH-01`–`AUTH-12`) implemented registration, login, `/api/auth/me`, single-use refresh rotation, device logout, HTTP-only cookies, exact-origin CORS and `Origin`/`X-CSRF-Protection: 1` middleware inside `apps/api`'s modular layout (`src/modules/auth/`, `src/middlewares/`, `src/config/`, `src/common/`). Currently `sessions` stores only the active `refreshTokenHash`, so presenting an already-rotated token cannot trigger family revocation, and `apps/web` still holds the Vite starter template. See [proposal](proposal.md) and the spec deltas under `specs/`.

## Goals / Non-Goals

**Goals:**
- Detect replay of any retired refresh token digest within a session's 7-day window and commit immediate revocation of that session without disturbing unrelated device sessions.
- Deliver the `apps/web` session and authentication foundation with public env validation, credentialed Axios transport, single-flight refresh, cross-tab lock/broadcast sync, sign-in/register forms, logout and protected user/admin routes.
- Activate React Testing Library (`apps/web/tests/component/`) and Playwright (`tests/e2e/`) suites alongside backend unit and PostgreSQL integration coverage.

**Non-Goals:**
- Multi-table token-family lineage or revoking unrelated devices on reuse.
- Event browsing, booking, cancellation, admin event CRUD screens, Redis or deployment.

## Decisions

### 1. Database representation (`packages/db`)

- Add `"retiredRefreshTokenHashes" text[] NOT NULL DEFAULT '{}'` to `sessions` via migration `20261213000010_session_reuse` (matching the existing `BEGIN; ... COMMIT;` SQL style), a GIN index `sessions_retiredRefreshTokenHashes_idx`, and `CHECK (NOT ("refreshTokenHash" = ANY("retiredRefreshTokenHashes")))`.
- **Rationale / Alternative**: Keeping retired digests on `sessions` preserves the agreed four-table schema (`users`, `sessions`, `events`, `bookings`) and `HTTP-02` readiness probe without adding a 5th table. Over a fixed 7-day session window with 15-minute access tokens, a normal session accumulates very few rotated hashes while rejecting any earlier token replay in that session.

### 2. Atomic reuse detection and transaction commit (`packages/services`, `packages/repositories`)

- Update `SessionRepository.rotate(hash, next)` to return a discriminated outcome (`{ status: "rotated", user, pair } | { status: "reused" } | { status: "invalid" }`) instead of returning `null` or throwing inside the database transaction on reuse.
- Inside a short Read Committed transaction in `PrismaSessions.rotate`:
  1. Acquire a row-level lock with `SELECT id, "refreshTokenHash", "revokedAt", "expiresAt" > clock_timestamp() AS active FROM sessions WHERE "refreshTokenHash" = ${hash} OR ${hash} = ANY("retiredRefreshTokenHashes") FOR UPDATE`.
  2. Under PostgreSQL Read Committed lock contention, if two callers race with the same current hash `H1`, the loser waits for the winner to commit; PostgreSQL then re-evaluates the `WHERE` predicate against the newly committed row and still matches via `${hash} = ANY("retiredRefreshTokenHashes")`.
  3. If no row matches -> return `{ status: "invalid" }`.
  4. If `row.refreshTokenHash !== hash` (meaning `hash` is in `"retiredRefreshTokenHashes"`) -> execute `UPDATE sessions SET "revokedAt" = COALESCE("revokedAt", clock_timestamp()) WHERE id = ${row.id}::uuid`, commit the transaction normally, and return `{ status: "reused" }`.
  5. If `row.revokedAt !== null || !row.active` -> return `{ status: "invalid" }`.
  6. Otherwise atomically update `refreshTokenHash = ${next.hash}` and `"retiredRefreshTokenHashes" = array_append("retiredRefreshTokenHashes", ${hash})`, call `next.issue(...)` before commit, and return `{ status: "rotated", user, pair }`. A signing failure aborts the transaction, keeping the original `refreshTokenHash` active and unretired.
- `Sessions.refresh` checks the returned status **after** the transaction commits and throws `new AuthFailure("INVALID_REFRESH")` for both `"reused"` and `"invalid"` so callers receive the uniform `401 INVALID_REFRESH` envelope without `Set-Cookie` while the committed `revokedAt` permanently blocks the stolen replacement.

### 3. Frontend architecture and dependency direction (`apps/web`)

- Organize `apps/web/src/` by feature and responsibility:
  - `config/env.ts`: validates `VITE_API_URL` (optional fallback `http://localhost:8000/api` only when unset in dev/test, or explicit non-empty valid `http(s)://.../api` URL; rejects malformed/blank values without secrets).
  - `lib/api-client.ts`: Axios instance with `baseURL`, `withCredentials: true`, and request interceptor injecting `X-CSRF-Protection: 1` on `POST`/`PUT`/`PATCH`/`DELETE` requests (matching `AUTH-10` without storing secrets).
  - `modules/auth/session-coordinator.ts`: encapsulates in-memory single-flight refresh promise (`inFlightRefresh`), cross-tab serialization via `navigator.locks.request("ticket-session-refresh", ...)` when available, `BroadcastChannel("ticket-auth-channel")` emitting only `{ type: "LOGIN" | "REFRESH" | "LOGOUT", tabId }`, and post-lock `GET /api/auth/me` recheck!
    - **How single-flight + cross-tab lock prevents false reuse revocation**: When tab A and tab B simultaneously hit `401 UNAUTHENTICATED` on protected endpoints, both enter the coordinator. Inside one tab, `inFlightRefresh` ensures only one refresh promise runs. Across tabs, `navigator.locks` grants the lock to tab A first; tab A runs `POST /api/auth/refresh`, broadcasts `"REFRESH"`, and releases the lock. Tab B then acquires the lock, immediately checks `GET /api/auth/me`: because the browser cookie jar already holds the newly rotated `access_token`, `/me` succeeds with `200` and tab B retries its original request **without** sending the stale `refresh_token`! If `/me` still fails with `401` (e.g., access expired independently or no active refresh happened), tab B performs `POST /api/auth/refresh` under the lock.
    - Logout also executes under the same `"ticket-session-refresh"` Web Lock (`POST /api/auth/logout`), clears TanStack Query user cache, and broadcasts `"LOGOUT"` so concurrent refresh attempts cannot race or leave stale UI state in sibling tabs.
    - Response interceptor excludes `/auth/` endpoints (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/me`) from automatic refresh interception and marks retried configs (`_retried = true`) so a second `401` fails immediately and clears session state.
  - `modules/auth/`: `auth.api.ts`, `auth.queries.ts` (TanStack Query `["auth", "me"]`), `components/` (`LoginForm`, `RegisterForm`, `ProtectedRoute`, `AdminRoute`, `SessionStatusBanner`), and `pages/` (`LoginPage`, `RegisterPage`, `DashboardPage`, `AdminPage`). Forms use `react-hook-form` + `@hookform/resolvers/zod` directly against `login` and `registration` schemas exported from `@repo/contracts`.
  - `App.tsx`: `QueryClientProvider` + `BrowserRouter` + shared layout with accessible `<main>`/`<nav>`, sign-in/sign-up/logout controls, loading/error states, and protected/admin route boundaries.

### 4. Testing pyramid and CI integration

- **Unit (`packages/services/tests/unit/auth.test.ts`, `apps/web/tests/unit/` if pure config/coordinator)**: test `Sessions.refresh` handling `"reused"` vs `"invalid"` via fake `SessionRepository`, and `apps/web` env validation.
- **Integration (`apps/api/tests/integration/auth-store.test.ts`, `apps/api/tests/integration/auth.test.ts`)**: verify `retiredRefreshTokenHashes` schema/CHECK/index, multi-step rotation + replay revocation (`R1` → `R2` → `R3`, replaying `R1` revokes `R3` while leaving device B active), pre-commit signing rollback leaving `retiredRefreshTokenHashes` untouched, and contended `FOR UPDATE` reuse revocation.
- **Component (`apps/web/tests/component/`)**: React Testing Library + mocked Axios/HTTP adapter + simulated `BroadcastChannel` / `navigator.locks` covering login/register validation & pending button disabling, single-flight refresh coalescing concurrent 401s, `/auth/` interceptor exclusion, cross-tab lock recheck + logout broadcast, and `USER`/`ADMIN`/unauthenticated route guards.
- **E2E (`tests/e2e/auth-session.spec.ts`)**: Playwright Chromium against live built API + Vite dev/preview + isolated `tickets_test` verifying registration -> login -> `/me` persistence across reload -> two-tab coordination/logout -> expired/revoked redirect to `/login` -> zero tokens in `localStorage`/`sessionStorage`.
- **CI (`.github/workflows/verify.yml`)**: Run `pnpm test:component` alongside `pnpm test:coverage` before DB setup; keep `pnpm test:e2e` verified locally (and document Chromium/server prerequisites clearly).

## Risks / Trade-offs

- **Browser lacking `navigator.locks` in legacy/jsdom contexts** → Provide a clean fallback to in-tab mutex + `BroadcastChannel` state notifications, and inject mockable lock/channel abstractions for deterministic component tests.
- **Growth of `retiredRefreshTokenHashes` over long-lived sessions** → Fixed 7-day absolute session expiry bounds rotation count; no unbounded retention across sessions.
- **Existing `AUTH-08` tests expecting winner survival on replay** → Update `apps/api/tests/integration/auth.test.ts` cleanly in RED/GREEN steps alongside the `AUTH-08` spec delta so tests and specification stay aligned.

## Migration Plan

1. Add `20261213000010_session_reuse` migration to `packages/db/prisma/migrations/` and update `schema.prisma`; run `pnpm db:generate` and `pnpm db:migrate:test` / `pnpm db:migrate:dev`.
2. Update `packages/services`, `packages/repositories`, and `apps/api` tests via Red-Green-Refactor.
3. Install `apps/web` packages (`react-router-dom`, `axios`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `lucide-react`, `zod`, `@repo/contracts`, Tailwind CSS, `@testing-library/user-event`, `@testing-library/jest-dom`) and build `apps/web` via Red-Green-Refactor.
4. Rollback: restore prior `apps/api` and `apps/web` builds; dropping the additive column/index is non-destructive to user/event/booking records if reverting.
