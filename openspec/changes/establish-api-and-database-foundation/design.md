# Design

## Context

At `911ad51`, `createApp()` returns an empty Express 5 app. The entry point validates before listening. The API tests spy on Express construction, so mounting middleware will require a compatible test boundary. The workspace already runs database-free unit coverage, has an uncached integration project and checks PostgreSQL identity in CI. `@repo/db` is a private manifest with no Prisma dependencies or schema. See [the proposal](proposal.md) for scope.

## Goals / Non-Goals

Preserve ENV-01 through ENV-06 and the two local Compose projects. Give later vertical slices a real migrated database, reproducible tests and a place to attach routes. Avoid speculative CRUD interfaces, generic repositories, test-only HTTP routes, automatic schema changes during startup and any feature-specific endpoint or seed.

## Decisions

### 1. Composition and HTTP (HTTP-01 through HTTP-03)

`apps/api` owns the launcher, `createApp`, route registration, JSON parser, error middleware and a class-based operations controller. Keep imports inert. The launcher wires the controller to an availability service interface and its class implementation in `packages/services`. The service owns a narrow database probe port and decides availability for missing configuration, failed access and timeout. A class in `packages/repositories` implements that port with the injected `packages/db` client. Use explicit `implements` and constructor-injected `private readonly` dependencies. Keep live checks independent of persistence. Services know neither Express nor Prisma. The probes have no current web consumer, so keep their JSON local and document both in OpenAPI.

| Anonymous request | Successful JSON | Failure |
| --- | --- | --- |
| `GET /api/health` | 200 `{"status":"ok"}` | Independent of storage |
| `GET /api/ready` | 200 `{"status":"ready"}` | 503 `{"status":"unavailable"}` |

Use `Cache-Control: no-store` for readiness. Prefer one fresh read-only statement that resolves required columns on all four tables without returning records, even when empty. A bare connection check would report an unmigrated database as usable. CI separately verifies the full schema. Bound the probe to two seconds including connection acquisition. Use driver connection and statement limits and release resources on every outcome. A response timer alone can leave database work running. Reuse one client per configured API process and disconnect on shutdown and test teardown. Unavailable storage must not block the listener.

Scope JSON parsing, route fallback and final error handling to the API. Map malformed JSON to 400, unknown paths to 404 and unexpected rejected handlers to 500 using the codes in HTTP-03. Emit fixed messages. Never serialize request bodies, driver errors or stack traces into diagnostics. Test rejected handlers through a test-owned Express harness with the real middleware. Authentication and CSRF policies belong with state-changing routes. These probes are read-only and disclose no identities.

### 2. Target selection (ENV-07, WS-06)

Keep `createEnv` pure and unchanged in shape. Resolve a separate Zod-validated database configuration from the same selected source in the API composition root. Pass it explicitly to the client factory. No extra library env files, global dotenv injection or secret forwarding to the web build.

| Mode | Source | Allowed connection |
| --- | --- | --- |
| Development | `apps/api/.env`, `KATA_DEV_PASSWORD` | `127.0.0.1:55432`, database and role `tickets_dev` |
| Test | `apps/api/.env.test`, `KATA_TEST_PASSWORD` | `127.0.0.1:55433`, database and role `tickets_test` |
| Production | Process `DATABASE_URL` only | Explicit PostgreSQL URL with host and database |

Keep local passwords file-scoped and build the URL using properly encoded credentials. Do not accept ambient URLs for local commands. A blank local example means unconfigured. Missing configuration permits API startup but forbids migration or test writes. A supplied malformed production URL is a configuration error. Production never reads local files. Keep target selection in API-owned tooling and inject the resolved target into Prisma CLI and tests. Use explicit command targets independent of a developer's ambient mode. Do not print connection strings or resolved secrets.

Check endpoint, expected database, role and schema before running a mutating command. Verify `current_database()`, `current_user` and `current_schema()` against the intended target using an authenticated connection. For migrations pass that same validated connection configuration to the CLI with no ambient override. Check identity again inside each fixture mutation or cleanup transaction on the actual connection. Deny on error. A database name suffix or `NODE_ENV=test` alone provides insufficient protection.

### 3. Prisma and migration ownership (WS-05, DATA-01 through DATA-06)

Use `packages/db` for schema, migration history, generated client and a client factory. Plan compatible Prisma CLI and client versions with the PostgreSQL driver adapter and its required driver/types. Verify compatibility with Node 24, ESM, pnpm and the installed compiler during setup. No ORM is installed yet. Pin compatible versions in the lockfile and review lifecycle script requirements. Keep generated code out of Git, coverage and formatting. Verify the existing tsup bundle resolves the runtime driver from a clean install.

Expose documented root commands `pnpm db:generate`, `pnpm db:migrate:dev` and `pnpm db:migrate:test`. Generate before type checks, builds and tests without requiring a live connection. Do not make configuration loading require credentials for generation. Run the migration commands uncached using the same reviewed history and explicit Prisma configuration. Reserve draft creation for development. Use migration deployment for replay, never schema push or automatic reset. See [Prisma configuration](https://www.prisma.io/docs/orm/reference/prisma-config-reference) and [custom migrations](https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations).

All tables use UUID primary keys and timezone-aware timestamps. Fields below are required unless marked `?`. Maintain `updatedAt` on changes including future direct SQL updates. Use restrictive foreign keys to retain history.

| Table | Fields besides id | Constraints and query paths |
| --- | --- | --- |
| users | name, email, passwordHash, role, createdAt, updatedAt | USER default or ADMIN. Unique normalized email for login and registration. |
| sessions | userId, refreshTokenHash, expiresAt, revokedAt?, createdAt, updatedAt | FK to users. Unique hash for rotation lookup. Index userId for session ownership. |
| events | eventCode, name, venue, category, dateTime, ticketPrice, totalSeats, seatsAvailable, createdAt, updatedAt, deletedAt? | Five agreed categories. Unique normalized code across all rows. Partial index on (dateTime, id) for non-deleted listings. Integer counts with both inventory bounds. |
| bookings | userId, eventId, tickets, ticketUnitPrice, totalPrice, status, idempotencyKey, bookedAt, cancelledAt?, updatedAt | FKs to users and events. Unique (userId, idempotencyKey). Index (userId, bookedAt, id) for history and (eventId, status) for confirmed counts. Positive integer tickets, valid status and matching cancellation timestamp. |

Use unique [expression indexes](https://www.postgresql.org/docs/17/indexes-expressional.html) on the lowercase, space-trimmed email and event code. Use the same expression for future lookups. Avoid a deletion filter on code uniqueness and duplicate plain indexes. Keys and hashes retain exact comparison. Store only hash fields, with fixture markers and no actual credentials.

Map Prisma Decimal to PostgreSQL unconstrained `numeric` with named SQL checks for finite, nonnegative values and `scale(value) <= 2` on all three amounts. Verify the resulting native type after replay. A fixed-scale column [coerces input to that scale](https://www.postgresql.org/docs/17/datatype-numeric.html) before a check can reject excess digits. Assert rejection of 1.005 through a parameterized database write. Preserve custom SQL in future migration diffs. Check `totalPrice = ticketUnitPrice * tickets` in the booking row. Never join to the current event price to calculate history.

### 4. Transactions and verification

Use short migration transactions for compatible DDL and roll back failed fixture writes. No live inventory mutation service belongs here. Local checks enforce bounds only. The later booking engine must maintain `seatsAvailable = totalSeats - confirmedTicketCount` by conditional updates and booking writes in one transaction, locking the event before booking rows. A cross-table aggregate cannot be enforced by a normal row check. Do not add triggers that could double-apply future seat changes.

Use real PostgreSQL 17 with the production migration history. For contention, give two transactions independent connections. Hold the first insert open, issue the duplicate, observe the blocker via a third connection with a bounded wait, then commit the first. Assert one uniqueness failure and one persisted row. Always release transactions and pools in teardown. Avoid timing guesses. Use per-run UUIDs and rollback where possible. For committed fixtures, delete only owned IDs in dependency order (bookings and sessions, then events and users) in a guarded transaction. Never truncate or drop schemas. Verify a second run's sentinel survives.

Keep all tests under each workspace's `tests/unit/` or `tests/integration/`. Unit tests use synthetic settings, fake ports and controlled time. Integration tests use Supertest, the actual client and real migrated storage. Replace the existing inert Express mock with a call-through spy or equivalent observation that preserves the pre-initialization assertions. Keep environment tests independent of private files.

### 5. Delivery (VERIFY-07)

Generate after frozen install. Preserve format, lint, strict type checks, builds and backend unit coverage before database setup. Start the existing isolated test Compose project with ephemeral settings. Verify identity, replay migrations and require `pnpm test:integration` on each revision from the first real integration test. Keep unit coverage labeled separately. Use no RED exclusions, skipped failures or fabricated coverage. Check pending suite labels and report hosted results only when observed.

## Risks / Trade-offs

- Custom index and decimal checks can drift from the ORM model → inspect migration SQL, database catalogs and negative writes after clean replay.
- An overbroad test cleanup could damage another run → require both identity verification and fixture ownership. Use isolated copies for negative checks.
- A public probe can increase load → keep it read-only, bounded and independent of user traffic or data volume.
- Building all tables early fixes persistence choices before workflows exist → keep domain operations in their feature changes and evolve via forward migrations.

## Migration Plan

Introduce client generation first, then guarded target selection, small ordered migrations and tests, followed by the HTTP wiring. Rehearse fresh and repeat deployment on disposable targets. Compare migration checksums and catalog definitions, then run CI-equivalent checks. On failure stop before further writes, inspect the failed migration and preserve data. Roll back compatible application code independently. Use a reviewed corrective migration for applied schema changes and never edit published history or reset a shared database.
