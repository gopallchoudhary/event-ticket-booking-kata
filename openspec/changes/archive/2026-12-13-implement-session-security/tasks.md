# Tasks

Read `AGENTS.md`, `proposal.md`, `specs/`, and `design.md` before applying. Keep all tests outside `src/` under the owning workspace's `tests/unit/`, `tests/integration/`, `apps/web/tests/component/`, or root `tests/e2e/`. Mechanical dependency installation and wiring need no artificial failures; all behavioral increments follow Red-Green-Refactor with separate verified RED and GREEN commits using `Co-authored-by: Google Antigravity <AI@users.noreply.github.com>`.

## 1. Refresh token reuse detection (DATA-02, AUTH-08)

- [x] 1.1 Drive the schema requirement (`DATA-02`) with a failing catalog/constraint integration check in `apps/api/tests/integration/sessions.test.ts` verifying `"retiredRefreshTokenHashes"` (`text[]`, non-null default empty), its GIN index, and rejection of inserting/updating a session whose `"refreshTokenHash"` appears in `"retiredRefreshTokenHashes"`. Add migration `20261213000010_session_reuse`, update `packages/db/prisma/schema.prisma`, run `pnpm db:generate` and `pnpm db:migrate:test`, and verify the integration checks pass.
- [x] 1.2 Drive `Sessions.refresh` reuse outcome handling in `packages/services/tests/unit/auth.test.ts` using a fake `SessionRepository` returning `{ status: "reused" }` and `{ status: "invalid" }`. Update `SessionRepository.rotate` and `Sessions.refresh` in `packages/services/src/auth.ts` so both throw `AuthFailure("INVALID_REFRESH")` without discarding repository-committed revocations, and verify unit tests pass.
- [x] 1.3 Drive `PrismaSessions.rotate` retired-hash appending and multi-rotation reuse revocation in `apps/api/tests/integration/auth-store.test.ts` (including `R1` -> `R2` -> `R3`, replaying `R1` committing `revokedAt`, pre-commit signing failure rollback leaving `"retiredRefreshTokenHashes"` unchanged, and leaving a second device session active). Implement the atomic `FOR UPDATE` retired-hash lookup and revocation in `packages/repositories/src/auth.ts` and verify integration tests pass.
- [x] 1.4 Update `apps/api/tests/integration/auth.test.ts` (`AUTH-08` replay and contended refresh scenarios) so replaying an already-rotated token or losing a raw HTTP race commits session revocation (`401 INVALID_REFRESH`, subsequent `/me` and winner refresh fail with `401`, unrelated device B stays `200`). Update `docs/openapi.yaml` and `README.md` to document token-family reuse revocation and verify `pnpm test:unit` and `pnpm test:integration` pass.

## 2. Web workspace dependencies and public configuration (WEB-01, VERIFY-08)

- [x] 2.1 Inspect compatible package versions and install `react-router-dom`, `axios`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `lucide-react`, `zod`, `@repo/contracts`, Tailwind CSS, `@testing-library/user-event`, and `@testing-library/jest-dom` in `apps/web`. Configure Tailwind CSS and testing setup (`apps/web/tests/setup.ts`) and verify `pnpm install --frozen-lockfile`, `pnpm --filter web check-types`, and `pnpm --filter web build` succeed.
- [x] 2.2 Drive public client config validation (`WEB-01`) with failing unit tests in `apps/web/tests/unit/env.test.ts` rejecting blank, malformed, or secret-like inputs and verifying `http://localhost:8000/api` resolution. Implement `apps/web/src/config/env.ts`, update `apps/web/.env.example` and `README.md` if needed, and verify unit tests and built asset checks contain no server secrets.

## 3. Credentialed Axios transport and cross-tab coordination (WEB-02, WEB-04, WEB-05)

- [x] 3.1 Drive the Axios client (`WEB-02`, `WEB-04`) with failing component/unit tests in `apps/web/tests/component/api-client.test.ts` asserting `withCredentials: true`, `X-CSRF-Protection: 1` on auth POSTs, single-flight coalescing of simultaneous `401` responses into one `POST /api/auth/refresh`, one-shot retry only, and exclusion of `/auth/` endpoints from refresh interception. Implement `apps/web/src/lib/api-client.ts` and verify tests pass.
- [x] 3.2 Drive cross-tab coordination (`WEB-05`) with failing tests in `apps/web/tests/component/session-coordinator.test.ts` using simulated `navigator.locks` and `BroadcastChannel`: verify overlapping refreshes serialize under the lock, the second waiter rechecks `/api/auth/me` instead of replaying a rotated cookie, logout runs under the lock and broadcasts `"LOGOUT"`, and zero token strings appear in broadcasts or web storage. Implement `apps/web/src/modules/auth/session-coordinator.ts` and verify tests pass.

## 4. SPA authentication UI, session state, and route guards (WEB-03, WEB-06, VERIFY-08)

- [x] 4.1 Drive TanStack Query session hydration and `LoginForm` / `RegisterForm` behavior (`WEB-03`) in `apps/web/tests/component/auth-forms.test.tsx`: verify schema validation via `@repo/contracts`, accessible error alerts, disabled submit buttons while pending, no auto-login after registration, and clean error clearing on edit. Implement `apps/web/src/modules/auth/auth.api.ts`, `auth.queries.ts`, `components/LoginForm.tsx`, and `components/RegisterForm.tsx`, and verify `pnpm test:component` passes.
- [x] 4.2 Drive protected routing, role guards, and logout sync (`WEB-06`) in `apps/web/tests/component/auth-routes.test.tsx`: verify loading state during `/me` hydration, redirect to `/login` when unauthenticated, `USER` vs `ADMIN` gate behavior on protected/admin routes, and cross-tab `"LOGOUT"` clearing cached user state. Implement pages, route guards, and layout in `apps/web/src/App.tsx`, and verify `pnpm test:component` and `pnpm --filter web build` pass.

## 5. End-to-end Playwright suite, CI, and verification (VERIFY-07, VERIFY-08)

- [x] 5.1 Activate `pnpm test:component` in `.github/workflows/verify.yml` alongside `pnpm test:coverage` before database setup, and update `README.md` test/CI documentation to reflect active component and browser checks.
- [x] 5.2 Drive end-to-end browser verification (`tests/e2e/auth-session.spec.ts`) against the built API (`node apps/api/dist/index.js`), Vite SPA, and isolated `tickets_test` PostgreSQL 17: verify registration -> login -> `/me` persistence on reload -> protected & admin route enforcement -> multi-tab concurrent refresh without false reuse revocation -> logout across tabs -> zero tokens in `localStorage`/`sessionStorage`. Verify `pnpm test:e2e` passes cleanly.
- [x] 5.3 Reproduce the full verification pipeline (`pnpm install --frozen-lockfile`, `pnpm db:generate`, `pnpm format:check`, `pnpm lint`, `pnpm check-types`, `pnpm build`, `pnpm test:coverage`, `pnpm test:component`, `pnpm db:migrate:test`, `pnpm test:integration` twice, combined backend V8 coverage, and `pnpm test:e2e`), run `openspec validate "implement-session-security" --strict --json`, update `docs/session-security-verification.md` and `README.md` (`My AI Usage`), and record pending `prompts/` exports.

## Workflow follow-up

- Review implementation, test evidence, and commit history before archiving `implement-session-security`.
