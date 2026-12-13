# Design

## Context

`ticketing-data` already deploys the PostgreSQL `events` and `bookings` schema (`20261213000004_events`, `05_inventory`, `06_price`, `07_bookings`), including normalized case/whitespace `eventCode` uniqueness (`events_code_normalized`), inventory CHECK bounds (`0 <= "seatsAvailable" <= "totalSeats"`), exact two-decimal price validation (`valid_price`), `active_events` partial index (`WHERE "deletedAt" IS NULL`), and restrictive foreign keys from `bookings` to `events`. `apps/api` already exposes cookie authentication, `protect(resolve, "ADMIN")`, `requireCsrfAndOrigin`, JSON validation middleware, and typed error mapping (`apps/api/src/middlewares/`, `apps/api/src/common/`). See [proposal](proposal.md) and [event-management spec](specs/event-management/spec.md).

## Goals / Non-Goals

**Goals:**
- Deliver the `implement-event-management` vertical slice cleanly across `packages/contracts`, `packages/services`, `packages/repositories`, and `apps/api/src/modules/events/` without modifying the existing database schema unless an unforeseen constraint gap arises.
- Preserve strict dependency direction (`apps/api` -> `@repo/contracts`, `@repo/services`, `@repo/repositories` -> `@repo/db`), keeping services independent of Express and Prisma.
- Enforce concurrency-safe capacity increments (`addSeats`) and restricted soft deletion using short PostgreSQL Read Committed transactions and deterministic row locking (`events` locked first).
- Follow `AGENTS.md` Test Execution and Resource Optimization rules throughout Red-Green-Refactor and feature verification.

**Non-Goals:**
- Ticket booking creation, cancellation, or idempotency execution (`implement-booking-management`, Change 09).
- React UI pages, forms, or TanStack Query event hooks (`apps/web`).
- Numbered seating, image uploads, external search engines, or Redis caching.

## Decisions

### 1. Shared validation and exact monetary representation (`packages/contracts`)

- Define event DTOs and validation schemas in `packages/contracts/src/events.ts` and export them alongside auth contracts from `packages/contracts/src/index.ts`.
- Represent `ticketPrice` in API inputs as a finite non-negative decimal (`number` or canonical decimal string matching `/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/`) normalized cleanly to a two-decimal canonical string (e.g. `"24.50"`, `"0.00"`) and stored/serialized back from PostgreSQL as a formatted two-decimal string via SQL formatting (`to_char(round("ticketPrice", 2), 'FM999999999990.00')`) rather than floating-point JavaScript `number` arithmetic.
- Validate `createEvent` (`eventCode`, `name`, `venue`, `category`, ISO timezone-aware `dateTime`, `ticketPrice`, positive safe-integer `totalSeats`), `updateEvent` (partial strict object forbidding `totalSeats`, `seatsAvailable`, empty bodies, and unknown keys), `addSeatsInput` (`quantity` positive safe integer), `eventIdParam` (`uuid`), and `eventListQuery` (`q`, `category`, `from`, `to`, `includePast` with range check `from <= to`).
- **Rationale / Alternative**: Returning formatted numeric strings in `EventDto` avoids binary floating-point drift (`19.99 * 3`) across JSON boundaries and aligns cleanly with future `TicketUnitPrice` / `TotalPrice` booking snapshots (`DATA-04`). Using separate `createEvent`, `updateEvent`, and `addSeatsInput` strict schemas prevents generic updates from overwriting seat counts (`AGENTS.md`).

### 2. Service interfaces, clock injection, and domain failures (`packages/services`)

- Add `packages/services/src/events.ts` defining framework-independent `EventDto`, `EventFilter`, `CreateEventData`, `UpdateEventData`, `EventRepository`, `EventService`, `EventClock`, and `EventFailure`.
- Implement `EventsManagement implements EventService` with constructor-injected `(repo: EventRepository, clock: EventClock = () => new Date())`.
- `EventsManagement.create` checks `data.dateTime.getTime() <= clock().getTime()` (throwing `EventFailure("VALIDATION_ERROR")`); `EventsManagement.update` performs the same check whenever `data.dateTime` is provided.
- Repository failures and `addSeats` / `softDelete` boundary errors map cleanly through `EventFailure` (`EVENT_NOT_FOUND`, `EVENT_CODE_TAKEN`, `EVENT_ALREADY_STARTED`, `EVENT_HAS_CONFIRMED_BOOKINGS`, `VALIDATION_ERROR`).
- **Rationale / Alternative**: Keeping validation of injected time in `EventsManagement` makes exact timestamp boundaries deterministically unit-testable without database queries, while repository operations validate start-time cutoffs against PostgreSQL `clock_timestamp()` after acquiring the row lock.

### 3. Atomic PostgreSQL operations and lock ordering (`packages/repositories`)

- Share a parameterized `Write` transaction helper across repositories (moving/generalizing `Tx`/`Write` in `packages/repositories/src/tx.ts` rather than duplicating transaction wrappers) and implement `PrismaEvents implements EventRepository` in `packages/repositories/src/events.ts`.
- **Catalog reads (`list`, `findById`)**: Execute read-only parameterized SQL queries filtering `"deletedAt" IS NULL` (plus `"dateTime" > clock_timestamp()` unless `includePast` is true), escaping `LIKE` metacharacters (`\`, `%`, `_`) in `q`, ordering deterministically by `"dateTime" ASC, id ASC`, and taking **no** `FOR UPDATE` row locks.
- **Create (`create`)**: Single `INSERT INTO events(...)` initializing `"seatsAvailable" = "totalSeats"` and mapping SQLSTATE `23505` (unique violation on `events_code_normalized`) to `EventFailure("EVENT_CODE_TAKEN")`.
- **Metadata update (`update`)**: Short transaction locking `SELECT id FROM events WHERE id = $1::uuid AND "deletedAt" IS NULL FOR UPDATE` (missing -> `EVENT_NOT_FOUND`), updating only supplied metadata fields (never `totalSeats` or `seatsAvailable`), and mapping `23505` to `EVENT_CODE_TAKEN`.
- **Atomic seat addition (`addSeats`)**: Short transaction locking `SELECT id, ("dateTime" > clock_timestamp()) AS upcoming FROM events WHERE id = $1::uuid AND "deletedAt" IS NULL FOR UPDATE`. Missing -> `EVENT_NOT_FOUND`; `!upcoming` -> `EVENT_ALREADY_STARTED`; otherwise atomically `UPDATE events SET "totalSeats" = "totalSeats" + qty, "seatsAvailable" = "seatsAvailable" + qty ...` (mapping integer range `22003` cleanly to `VALIDATION_ERROR`).
- **Restricted soft deletion (`softDelete`)**: Short transaction locking `events` first (`SELECT id, "deletedAt" FROM events WHERE id = $1::uuid FOR UPDATE`). Missing or non-null `"deletedAt"` -> `EVENT_NOT_FOUND`. Next check `SELECT 1 FROM bookings WHERE "eventId" = $1::uuid AND status = 'CONFIRMED' LIMIT 1`; if present -> `EVENT_HAS_CONFIRMED_BOOKINGS`. Otherwise `UPDATE events SET "deletedAt" = clock_timestamp()`.
- **Concurrency & Lock-Ordering Guarantee**: Because future booking/cancellation transactions (`implement-booking-management`) will also lock the target `events` row first before inserting or updating `bookings`, locking `events` before reading `bookings` in `softDelete` establishes a total lock order (`events` -> `bookings`) and prevents a concurrent booking from committing between the confirmed-booking check and soft-delete timestamp write.

### 4. API module structure, CSRF/CORS, and error boundary (`apps/api`)

- Organize `apps/api/src/modules/events/` cleanly matching `AGENTS.md`:
  - `event.controller.ts` (`EventController` class consuming `EventService`)
  - `event.routes.ts` (Express router, middleware attachment, fail-closed checks)
  - `event.module.ts` (composition root instantiating `PrismaEvents`, `EventsManagement`, `EventController`)
- Mount `/events` in `apps/api/src/routes/index.ts`.
- Extend CORS configuration (`apps/api/src/config/cors.ts`) via a reusable method-parameterized helper (`["GET", "POST"]` for `/auth`; `["GET", "POST", "PATCH", "DELETE"]` for `/events`) when `auth` is configured.
- Protect mutating `/api/events` routes (`POST`, `PATCH`, `DELETE`) with `requireCsrfAndOrigin(auth.origin)` before dispatch (`403 CSRF_REJECTED`), `protect(resolveUser, "ADMIN")` (`401 UNAUTHENTICATED` / `403 FORBIDDEN`), `requireJsonContentType` on JSON body routes (`415`), Zod `validateParams`/`validateQuery`/`validateBody` middlewares (`400 VALIDATION_ERROR`), and `Cache-Control: no-store` on authenticated/mutating responses.
- When `db` is unconfigured (`undefined`), all `/api/events` routes fail closed with `503 EVENTS_UNAVAILABLE`. When `auth` is unconfigured (`undefined`), public `GET` reads work against `db` while admin mutations fail closed with `503 AUTH_UNAVAILABLE`.
- Extend `apps/api/src/common/errors/http.error.ts` and `error.middleware.ts` to map `EventFailure` codes cleanly and map storage connectivity failures (`isStorageUnavailable`) under `/api/events` to `503 EVENTS_UNAVAILABLE`.
- Document all `/api/events*` operations, schemas, queries, and errors in `docs/openapi.yaml`.

### 5. Scoped verification & TDD strategy

- Follow strict Red-Green-Refactor increments with separate `RED` and `GREEN` (and optional `REFACTOR`) commits for each contract, service, repository, HTTP route, and concurrency behavior.
- In keeping with `AGENTS.md` *Test Execution and Resource Optimization*:
  - During `RED`: run only the newly written failing test file (`pnpm exec vitest run <file>`).
  - During `GREEN` / `REFACTOR`: run the affected workspace/file unit or integration tests and directly affected regression tests rather than the whole monorepo suite or full V8 coverage report.
  - Retain all critical PostgreSQL repository, constraint, boundary-date, authorization, CSRF, and real two-connection contention integration tests in `apps/api/tests/integration/` (`event-store.test.ts` and `event-routes.test.ts`).
  - Defer full backend suite completion (`Change 09`), frontend completion (`Change 11`), full coverage regeneration, and Playwright E2E suite (`Change 12`) to their planned milestone changes.

## Risks / Trade-offs

- **Global integer limit on `addSeats` / `totalSeats`** -> Validating a bounded positive safe 32-bit integer in Zod contracts and mapping SQL `22003` overflow to `VALIDATION_ERROR` prevents unhandled `500` errors on extreme quantities.
- **Public GET `/api/events` availability when `auth` is disabled** -> Keeping read-only catalog queries working when `db` is present without requiring `JWT_ACCESS_SECRET` avoids unnecessarily breaking read-only health/catalog tests, while keeping all admin writes strictly fail-closed (`503`).
- **Pre-`bookings` service soft-delete testing** -> Integration tests in `event-store.test.ts` and `event-routes.test.ts` will seed `bookings` rows directly via test fixtures (`CONFIRMED` vs `CANCELLED`, matching `apps/api/tests/integration/events.test.ts` and `bookings.test.ts`) to prove restricted soft deletion and lock contention without waiting for Change 09.
