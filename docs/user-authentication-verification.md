# User authentication verification

Clean-checkout verification on `c15b23d` passed the CI sequence using Node.js 24, pnpm 11.25.0, Turborepo 2.11.14 and an isolated PostgreSQL 17 container (`tickets_test` on `127.0.0.1:55433`).

## CI order and coverage

Before adding test credentials or migrating storage, the clean checkout passed `pnpm install --frozen-lockfile`, credential-free `pnpm db:generate`, `pnpm format:check`, `pnpm lint`, `pnpm check-types`, `pnpm build` and `pnpm test:coverage` (10 files, 92 unit tests).

In the local workspace, an untracked IDE runtime hook file at `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` causes `pnpm format:check` to fail locally because Prettier ignores only the root `.gitignore` and `.prettierignore`; all tracked files and clean checkouts pass Prettier.

After starting an isolated PostgreSQL 17 instance (`SELECT current_database()` = `tickets_test`) and deploying migrations with `pnpm db:migrate:test`, two consecutive runs of `pnpm test:integration` passed with 10 files and 47 tests each, followed by combined V8 coverage (20 files, 139 tests).

| V8 scope                                  | Statements | Branches | Functions | Lines  |
| ----------------------------------------- | ---------- | -------- | --------- | ------ |
| Unit only, as run in CI (92 tests)        | 46.7%      | 47.12%   | 44.94%    | 46.12% |
| Unit and integration together (139 tests) | 97.49%     | 94.76%   | 98.87%    | 98.31% |

Reproduce the second row with `pnpm exec vitest run --project unit --project integration --coverage --coverage.reportsDirectory=coverage/combined` after `pnpm db:migrate:test`.

### Coverage gaps and unrun checks

- `apps/api/src/auth.ts` (lines 42–45): `AuthController.login` `400 VALIDATION_ERROR` branch is covered by `packages/contracts/tests/unit/auth.test.ts` schema tests, not by an HTTP invalid-body login request.
- `packages/services/src/auth.ts` (line 92): the false branch of `hash ? this.repo.revoke({ hash }) : false` when `logout` receives neither an access cookie nor a syntactically valid refresh token is uncovered.
- Defensive runtime and sub-second guards remain uncovered by tests: `apps/api/src/errors.ts` (lines 50–51, post-headers forwarding), `apps/api/src/index.ts` (line 29, disconnect failure exit code), `apps/api/src/server.ts` (line 86, non-test `NODE_ENV` branch inside `write`), `apps/api/src/tokens.ts` (line 31, `iat <= now && exp <= iat + 900` false branch), `packages/db/src/index.ts` (line 42, empty `identitySql` result) and `packages/repositories/src/auth.ts` (line 70, `now >= end` integer-second truncation boundary).
- GitHub-hosted Actions (`ubuntu-latest`), Linux runtime execution, component tests (`apps/web/tests/component/`) and Playwright browser journeys (`tests/e2e/`) remain unrun or pending UI implementation.
- `pnpm db:seed:admin` was exercised against a disposable development database during task 5.6 and its inputs and transaction writer are covered by unit and integration tests; the CLI entrypoint was not re-run against `tickets_dev` in this final test-target pass.

## Built API lifecycle and browser boundary

Running `node apps/api/dist/index.js` from the clean checkout verified:

1. **Disabled startup (without DB and with migrated `tickets_test`)**: `GET /api/health` returned `200 {"status":"ok"}`, `GET /api/ready` returned `503` without DB and `200 {"status":"ready"}` with migrated DB, and all five `/api/auth/*` endpoints returned `503 AUTH_UNAVAILABLE` with `Cache-Control: no-store` and no `Set-Cookie`.
2. **Built web bundle isolation**: `apps/web/dist/` contained no `JWT_ACCESS_SECRET`, `KATA_TEST_PASSWORD` or runtime secret values.
3. **CORS preflight and CSRF rejection**: `OPTIONS /api/auth/login` granted credentialed `POST` only to configured `http://localhost:5173` (`Vary: Origin`) and omitted grants for `https://evil.example`. All four POST endpoints (`register`, `login`, `refresh`, `logout`) returned `403 CSRF_REJECTED` with `Cache-Control: no-store` and no cookies when `Origin` was missing, `null` or untrusted, or when `X-CSRF-Protection` was missing or `0`.
4. **Account and session lifecycle**:
   - `POST /api/auth/register` normalized name/email, returned `201` with the 4-field `USER` profile and issued no cookies.
   - `POST /api/auth/login` accepted case-variant email, returned `200` and issued `HttpOnly`, `SameSite=Lax`, host-only `access_token` (`Path=/api`, `Max-Age=900`) and `refresh_token` (`Path=/api/auth`, `Max-Age=604800`).
   - `GET /api/auth/me` returned `200` with the current public profile.
   - `POST /api/auth/refresh` rotated both cookies (`200`), preserved usability of the replacement `access_token` on `/api/auth/me` and rejected replay of the retired refresh token with `401 INVALID_REFRESH` and no `Set-Cookie`.
   - `POST /api/auth/logout` returned `204` with empty body, cleared both cookie paths (`Expires=Thu, 01 Jan 1970 00:00:00 GMT`) and immediately rejected subsequent `/api/auth/me` (`401 UNAUTHENTICATED`) and `/api/auth/refresh` (`401 INVALID_REFRESH`) requests.
5. **Storage outage and recovery**: Stopping the isolated PostgreSQL container while the built API remained running caused `GET /api/ready` (`503 {"status":"unavailable"}`) and all five `/api/auth/*` operations (`503 AUTH_UNAVAILABLE`) to fail closed while `GET /api/health` stayed `200 {"status":"ok"}`. Restarting the container restored `GET /api/ready` (`200`) and `/api/auth/me` (`200`) without restarting the API.
6. **Log and tracked-file hygiene**: Captured built-API logs contained zero occurrences of `JWT_ACCESS_SECRET`, `KATA_TEST_PASSWORD`, user password, `$2b$` hashes, raw JWTs (`eyJ`), raw refresh tokens or connection strings. Tracked files contain no real `.env` files or leaked secrets.

## Traceability

| Requirement | Tasks                   | RED → GREEN / DOCS / REFACTOR                                                       | Evidence                                                                                                                           |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| ENV-08      | 1.1–1.5                 | cc5bb3a, 1088b34 → 53bb73d, ee8f8b7 → 9fb693c, 8d97103 → f9c9d00, 1a7d0e6           | Mode-isolated auth settings, startup validation before Express creation, disabled `503`, built-API checks                          |
| AUTH-01     | 3.1, 3.3, 3.6           | 71a1b6c → c0363d7, 17d960c → a3d6337, d6db291 → 463ecfb, cf17de0                    | Flat 4-field profile, bcrypt cost-12 hash, `USER` role, zero sessions/cookies on `201`                                             |
| AUTH-02     | 3.1–3.2, 4.1            | 71a1b6c → c0363d7, 1096ba2 → fbb21af, 533f174 → 03c7b4d                             | 1–100 code-point name, <=254 email, 8-code-point/72-byte password rules, login schema separation                                   |
| AUTH-03     | 3.4–3.7                 | f070743 → 3adf0cd, 181f4d9 → 26188db, 0082ed7, c15b23d                              | `lower(btrim(email))` collision `409 EMAIL_TAKEN` and contended `LOCK TABLE` serialization (`[201, 409]`)                          |
| AUTH-04     | 4.1–4.3, 4.5            | 533f174 → 03c7b4d, f2d4df3 → d26429a, 6ddaa8a → ff52b73, b9ba91b → 396d688, 5c30068 | Uniform `401 INVALID_CREDENTIALS`, dummy bcrypt check, independent 7-day sessions, SHA-256 hashes                                  |
| AUTH-05     | 4.4, 6.1                | 9e3379e → 3355d87, 65b282e → eef1b6f                                                | Host-only `HttpOnly` `SameSite=Lax` cookies at `/api` and `/api/auth`, `Secure` policy, expiry cap                                 |
| AUTH-06     | 5.1–5.3                 | 348c28a → 727773f, 49f984f → 24154e8, 8584987                                       | HS256 claim/scope/expiry verification, DB session/subject check, `/api/auth/me` query isolation                                    |
| AUTH-07     | 5.4                     | f5e3500 → 80bbef6                                                                   | `protect(..., "ADMIN")` middleware (`401`/`403`/`200`) enforcing live DB role after demotion                                       |
| AUTH-08     | 6.1–6.4                 | 65b282e → eef1b6f, 4523587 → a35d83f, 14e7c3e                                       | Atomic `FOR UPDATE` hash rotation, fixed session expiry, contention `[200, 401]`, signing rollback, post-wait expiry               |
| AUTH-09     | 6.5–6.8                 | 6960b26 → 4878f85, be3976d, 93faf96 → 6a991b1, 94378ae                              | Access-first revocation, expired-access fallback, forged-access rejection, refresh/logout lock ordering, both cookie paths cleared |
| AUTH-10     | 2.1–2.3                 | f654172 → 91f2130, e45afd3 → e56686e, 7a4ef09 → 99aa6bd, bf8b43b                    | Exact-origin preflight, `403 CSRF_REJECTED` across all four POST routes, `415` media check, `400 INVALID_JSON`                     |
| AUTH-11     | 1.4, 2.2, 4.3, 4.5, 6.2 | f126294 → 000a4f8, 6ddaa8a → ff52b73, 14e7c3e                                       | `Cache-Control: no-store`, safe error envelope, `503 AUTH_UNAVAILABLE` on DB outage, transaction rollback, clean logs              |
| AUTH-12     | 5.5–5.6                 | fcca29f → 64e29fb, ab7a8d3 → 8d949f2, 5ab4b26                                       | `adminInput` development-only validation and `seedAdmin` identity-checked insertion refusing upgrades                              |
