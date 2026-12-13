# Proposal

## Why

The workspace already persists users, sessions, events, and bookings in PostgreSQL (`ticketing-data`) and authenticates `USER` and `ADMIN` callers over cookie-backed sessions (`user-authentication`, `implement-session-security`), but exposes no application layer or HTTP endpoints to create, update, search, resize, or soft-delete events. Implementing the event management vertical slice next provides the authoritative event catalog and concurrency-safe inventory mutations needed before ticket booking can run on top of real events.

## What Changes

- Define shared event contracts, normalized inputs, filter queries, monetary price formatting/validation, and typed DTOs in `packages/contracts`.
- Introduce framework-independent `EventService`, `EventRepository`, and typed `EventFailure` domain errors in `packages/services`, separating business rules and clock/transaction ports from persistence.
- Implement `PrismaEvents` in `packages/repositories` using atomic PostgreSQL transactions, row-level locking (`FOR UPDATE`), normalized `eventCode` uniqueness mapping, atomic `add-seats` increments (`totalSeats` and `seatsAvailable`), inventory-preserving metadata updates, and restricted soft deletion.
- Wire `apps/api/src/modules/events/` (`event.controller.ts`, `event.routes.ts`, `event.module.ts`) and mount `/api/events` in `apps/api/src/routes/index.ts` with centralized error mapping, credentialed CORS/CSRF protection on cookie-authenticated mutations, and `protect(..., "ADMIN")` authorization.
- Extend `docs/openapi.yaml` with complete event request, query, response, and error contracts.
- Add unit tests in `packages/contracts/tests/unit/`, `packages/services/tests/unit/`, and `apps/api/tests/unit/`, plus real PostgreSQL 17 and Supertest integration and concurrency tests in `apps/api/tests/integration/`.

## Capabilities

### New Capabilities
- `event-management`: Public active-event catalog listing/filtering/detail retrieval and administrator-only event creation, metadata updates, atomic capacity increases (`POST /api/events/:id/seats`), and restricted soft deletion (`DELETE /api/events/:id`).

### Modified Capabilities

None. Existing database constraints in `ticketing-data` (`DATA-03` and `DATA-04`) and authentication/CSRF behavior in `user-authentication` remain unchanged.

## Impact

- **Affected workspaces:** `packages/contracts`, `packages/services`, `packages/repositories`, `apps/api`, `docs/openapi.yaml`.
- **Unchanged boundaries:** `apps/web` (React event browsing and admin screens belong to later web changes), `packages/db` schema (reuses the migrated `events` and `bookings` tables unless a verification gap reveals a missing constraint).
- **Non-goals:** Booking creation/cancellation (`implement-booking-management`), web UI forms/pages, image uploads, numbered seating, Redis caching, or external search engines.
- **Dependencies & risks:** Depends on `user-authentication` middleware (`protect`, `requireCsrfAndOrigin`) and `ticketing-data` schema/constraints; concurrent `add-seats`, metadata updates, and restricted soft-delete transactions must coordinate safely on the `events` row lock ahead of future booking locks.
