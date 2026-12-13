# Proposal

## Why

The public catalog shows availability, but customers cannot yet confirm a booking. A stale seat count, a concurrent administrator change or a lost HTTP response must never oversell an event or charge the same request against inventory twice.

## What Changes

- Deliver the assessment booking flow through `POST /api/events/:id/book` with `{"tickets": 2}`. Authenticate the owner, check event eligibility and inventory, and create a confirmed booking with exact historical prices in one atomic inventory operation.
- Allow both `USER` and `ADMIN` to book for themselves. Preserve administrator-only event management and public catalog reads.
- Add the agreed retry protection. Require `Idempotency-Key`, return `201` on creation, `200` with the current booking on an identical retry and `409` on conflicting reuse. Keep cancelled keys reserved.
- Specify the project’s cutoff after lock waits, browser preflight, failure responses and controlled PostgreSQL contention tests. Document the API in OpenAPI and the README.
- Leave history and cancellation endpoints to `implement-booking-management`. Defer browser booking UI. Exclude payments, reservations, seat selection and new infrastructure.

## Capabilities

### New Capabilities

- `ticket-booking` — authenticated ticket purchase requests, price snapshots, inventory consistency, retries and failure recovery.

### Modified Capabilities

- `event-management` — clarify EVT-08 so its administrator rule covers event creation, metadata changes, seat additions and deletion. Booking under the same URL prefix is an ordinary authenticated operation.

## Impact

`apps/api` owns the HTTP boundary and dependency wiring. `packages/contracts` defines the wire format, `packages/services` owns the use case and repository contract, and `packages/repositories` coordinates persistence. The plan depends on the existing `user-authentication` session checks, `ticketing-data` constraints in `packages/db` and event row locking in `event-management`. No schema migration or new dependency is expected.

Critical risks are stale eligibility after waiting, a duplicate consuming the final seats, conflicting keys spanning different events and partial commits. A client omitting the required header receives `400`. All material access and retry decisions are resolved.
