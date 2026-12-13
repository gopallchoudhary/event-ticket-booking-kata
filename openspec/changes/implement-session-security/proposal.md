# Proposal

## Why

Backend authentication (`AUTH-01`–`AUTH-12`) enforces single-use refresh tokens, HTTP-only cookies and CSRF protections, but two gaps remain before user sessions are end-to-end secure. First, a stolen refresh token rotated before the victim notices can leave the attacker's successor session active because one stored hash cannot distinguish a retired token from an unknown value. Second, `apps/web` is still a placeholder app with no Axios credentialed client, single-flight refresh, cross-tab lock/broadcast coordination, sign-in/registration UI, route guards or browser verification.

## What Changes

- **BREAKING** (`AUTH-08` modification): Record retired refresh token digests on each session so any replay of an already-rotated token immediately revokes that compromised session (leaving unrelated device sessions intact per `AUTH-09`) and rejects both the replayed token and any active replacement with `401 INVALID_REFRESH`.
- Add a minimal schema migration (`packages/db`) storing `retiredRefreshTokenHashes` on `sessions` while retaining the agreed four-table database model (`users`, `sessions`, `events`, `bookings`).
- Implement the `apps/web` session and authentication foundation: validated public `VITE_API_URL`, Axios client with `withCredentials: true` and `X-CSRF-Protection: 1` on state-changing auth calls, per-tab single-flight refresh plus cross-tab `navigator.locks` and `BroadcastChannel` coordination, TanStack Query `/me` hydration, React Hook Form + Zod sign-in/registration forms reusing `@repo/contracts`, logout flow, protected user/admin route guards, and accessible loading/error/pending states.
- Add React Testing Library component tests (`apps/web/tests/component/`), Playwright E2E session journeys (`tests/e2e/`), and activate `pnpm test:component` in CI (`verify.yml`).

## Capabilities

### New Capabilities

- `web-session`: Browser SPA authentication UI, credentialed Axios transport, single-flight refresh, cross-tab lock/broadcast synchronization, protected route guards, and zero-storage token isolation.

### Modified Capabilities

- `user-authentication`: **BREAKING** update to `AUTH-08 Single-use refresh` so replaying any retired refresh token immediately revokes that session instead of leaving the winning replacement usable.
- `ticketing-data`: Extend `DATA-02 User and session integrity` to store retired refresh token digests alongside the active hash on `sessions` without storing raw tokens or adding tables.
- `delivery-verification`: Update `VERIFY-07 Migrated integration checks` to run the newly active component test suite in CI while keeping E2E notes truthful.

## Impact

- **Backend & DB**: `packages/db` (additive `sessions` migration and Prisma schema update), `packages/services` (`SessionRepository.rotate` discriminated result / reuse handling), `packages/repositories` (`PrismaSessions.rotate` lock, retired-hash detection, and committed revocation), `apps/api` tests (`apps/api/tests/integration/auth.test.ts` updated for `AUTH-08` reuse revocation).
- **Frontend & Testing**: `apps/web` (install approved React Router, Axios, TanStack Query, React Hook Form, `@hookform/resolvers`, Tailwind CSS, Lucide React, `@repo/contracts`, `zod`), `apps/web/tests/component/`, `tests/e2e/`, `.github/workflows/verify.yml`, `README.md`, and `docs/`.
- **Non-goals**: Event browsing/booking/admin event CRUD screens, password reset, email verification, Redis/external session stores, and production deployment remain outside this change.
