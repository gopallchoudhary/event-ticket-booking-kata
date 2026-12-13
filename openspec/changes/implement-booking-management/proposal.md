# Proposal

## Why

Customers can book tickets but cannot retrieve their own history or release tickets they no longer need. Cancellation must return exactly the booked quantity even when another request is changing the same event.

## What Changes

- Deliver the assessment's owner-only history and cancellation flows through `GET /api/bookings/me` and `POST /api/bookings/:id/cancel`. Preserve cancelled rows, original prices and booking timestamps. Restore inventory only on the first successful cancellation before the current event start.
- Apply the agreed API decisions. History pairs current event details with booking-time amounts and a read-time `canCancel` hint. A missing or foreign booking returns the same `404` for both roles. Cancellation returns the updated booking with `200`, followed by `409` on a repeat.
- Verify the aggregate inventory rule under contention, rollback and schedule changes. Exercise creation replay against an actual cancellation. Update OpenAPI and README and record the complete Change 09 backend test results.
- Exclude frontend work, partial cancellations, refunds, administrator overrides, additional history filters and pagination. Keep the booking creation contract unchanged.

## Capabilities

### New Capabilities

- `booking-management` — private history and owner-initiated cancellation of existing bookings, including the effect of each transition on availability.

### Modified Capabilities

None. Existing session, booking creation, event administration and persistence requirements remain in force.

## Impact

The work spans `apps/api`, `packages/contracts`, `packages/services` and `packages/repositories`. It uses `user-authentication` for identity, `ticket-booking` for snapshots and retries, `event-management` for the effective schedule and deletion policy, and `ticketing-data` for the existing relations and constraints. No migration, new dependency or deployment setting is expected.

The main risks are disclosing another account's booking, acting on stale eligibility and restoring seats twice. The plan addresses them with owner-scoped reads, a decision after lock waits and one conditional transition in the inventory transaction. The material API decisions are settled.
