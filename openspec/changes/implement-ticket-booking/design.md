# Design

## Context

See proposal.md for scope. The existing event router accepts public reads, then applies ADMIN guards to catalog mutations. Its preflight permits only Content-Type and X-CSRF-Protection. PostgreSQL already enforces DATA-03 through DATA-06. Those row constraints cannot reconcile counts across events and bookings. The catalog's own seat and price display can become stale before a booking reaches the server.

## Goals / Non-Goals

**Goals**

Give each committed allocation one authoritative time, unit price, quantity and owner. Make a lost response safe to retry even after the final seats sell. Keep event writes compatible with the current locking order.

**Non-Goals**

Do not implement cancellation or history APIs, temporary holds, payment, frontend changes, distributed locks, a separate retry store or schema changes. A replay may read a cancelled fixture. Cancellation itself belongs to the next change.

## Decisions

### Keep booking separate from catalog administration

Mount a functional booking router for `/:id/book` inside the existing events module under `/api/events`. Wire a `BookingController` class via `modules/bookings/booking.module.ts`, reusing the session service and guarded database writer. Keep auth, event reads and the four admin routes intact. A separate application-level mount after the events router would risk its OPTIONS handler consuming booking preflights.

Extend event CORS configuration to allow Idempotency-Key for the exact configured origin with credentials. Preserve the auth preflight allowlist. Apply no-store to the booking path before the existing JSON parser so malformed bodies also receive it. Keep the existing malformed JSON error. For parsed requests check dependency availability, Origin and CSRF proof, cookies, `protect` without a role restriction, JSON media type, UUID, key and strict body. Read the owner from `res.locals.user`. A refresh credential alone never authorizes dispatch. Map booking failures centrally, avoiding the capacity-specific message currently attached to EVENT_ALREADY_STARTED. Use BOOK-01, BOOK-02 and BOOK-07 for response codes.

In `packages/contracts` use browser-safe Zod inputs and the strict BOOK-03 response, including validation for cancelled snapshots. Reuse the UUID rule and normalize UUID case before comparison. Accept exactly one key after HTTP field parsing. The proposed visible ASCII limit accommodates UUIDs and opaque client keys while rejecting comma-joined duplicates. Do not case-fold or log it. Exclude credentials and the key from every DTO. Document that clients generate one fresh key per intention and resend that same key on any uncertain result.

### Use one atomic repository operation

`BookingController` depends on `BookingService`. A service class implements this interface and takes a service-owned `BookingRepository`. A `PrismaBookings` class implements that port. Use explicit `private readonly` constructor injection and existing package exports. Keep Express and Prisma outside `packages/services`. Use a command containing owner UUID, event UUID, quantity and key. Return a discriminated result for created versus existing records. The service compares the existing event and quantity to decide replay or conflict. It never exposes another user's result.

Keep the entire inventory operation in the repository. Separate service calls for reading availability, saving a booking and decrementing seats would lose the shared transaction. Keep pure amount calculation in the business layer using integer cents from exact numeric text, multiplying by the integer quantity and formatting two decimals. Use this helper on the returned unit price inside the transaction. No floating-point conversion or fixed-width price masks. PostgreSQL checks the exact product independently. Validate the result before allowing commit so serialization cannot silently truncate an amount.

### Serialize on the event, then arbitrate by user and key

Use the existing `Write` callback and parameterized SQL with explicit PostgreSQL Read Committed isolation for booking. Retain `createDbWrite` test identity checks. Keep changes to timeout options local to booking. Only a new operation takes an event lock.

1. Authenticate and validate before starting the transaction. Inside it look up the user's exact key across all statuses without joining events. Return an existing record immediately. For a miss proceed to allocation.
2. Lock the target event by UUID with `SELECT ... FOR UPDATE`. Include deleted rows for classification. No booking row lock precedes this lock. After waiting, re-read the user/key in a separate statement with a fresh snapshot, including when the target is absent. A same-event winner may have consumed all seats while this caller waited. Resolve that prior result before eligibility. Reject a missing or deleted event for a fresh key.
3. In a new statement after lock acquisition, sample `clock_timestamp()` once at millisecond precision, truncating to the timestamp scale of `events.dateTime`. Use a single materialized value in the conditional update and return it with the locked price. Require the matching ID, no deletion, strictly later start and sufficient availability. Subtract only the requested quantity. Return the same sampled instant even on a failed predicate via a decision row and optional update result so classification uses the same instant. Give started status precedence over shortage. Never use request time, transaction start, the initial locking projection or a later clock read for this decision.
4. On success insert a CONFIRMED row with the owner, event, quantity, unit and total, exact key, explicit decision time as `bookedAt` and null cancellation time. Use the returned database identity. The booking default timestamp reflects transaction start and would be stale after a wait. A later commit is valid because allocation occurred strictly before the start.
5. Use targeted `ON CONFLICT ("userId", "idempotencyKey") DO NOTHING RETURNING`. A missing insert result means a concurrent key winner, including on another event. Throw a dedicated internal signal to roll back the entire transaction, including the deduction. Only after rollback read the winner in a fresh transaction for that owner and key, then resolve replay or conflict. Never commit a deduction on the no-insert path, continue an aborted transaction or treat unrelated constraint errors as duplicates. A missing winner after that signal is an internal failure.
6. Return `201` only after commit. A `200` replay returns the status visible at lookup, even after cancellation, deletion, sellout or start. A valid changed payload on an already bound key conflicts. Only committed successes reserve keys. Independently rejected attempts create no durable record.

Read Committed plus explicit event locking coordinates with `PrismaEvents.update`, `addSeats` and `softDelete`. The conditional update also takes a write lock. Booking inserts acquire index and foreign key protection. Every path touches at most one event, then booking data. Future cancellation must lock the event before changing a booking. Deletion checks confirmed rows after taking the event lock. A successful booking changes availability by minus the quantity and confirmed demand by plus the quantity. Rollback changes neither. No extra lock is required for browsing or replay.

### Bound contention and recover from failed attempts

Set booking transaction acquisition and execution limits explicitly (proposed 2 seconds and 5 seconds per attempt). Respect the existing 1500 ms statement and 1800 ms query limits. Set a transaction-local lock timeout below the statement timeout, proposed 1000 ms. Commit or rollback releases locks. Keep network work, sleeps and client interaction outside transactions.

Retry a confirmed deadlock or serialization abort (40P01, 40001 or the corresponding verified Prisma transaction conflict) once with a fresh transaction and the same command. Recheck eligibility on each attempt. No automatic retry on lock, statement, connection or interactive transaction timeout. Return sanitized `503` on exhaustion or unavailability. For uncertain commit acknowledgement, never promise rollback or tell a client to switch keys. Repeat with the same key to resolve the outcome. Map unexpected failures to `500` and never leak driver details. Preserve domain failures without retry.

## Risks / Trade-offs

- Hot events serialize writes → keep the transaction short and test actual contention and timeout recovery separately from normal capacity tests.
- Same key on different events → use the existing unique index as the final arbiter. A user-wide lock would unnecessarily serialize independent bookings. No migration is needed. The event/status index supports deletion checks and restrictive foreign keys preserve history.
- Stale price or cutoff → exercise both writer orders using independent connections and confirmed blocking. Verify equality with deterministic business-rule tests and a database wait that crosses the start. Use an observer checking the relevant backend IDs, a bounded deadline and guaranteed cleanup. Never count simultaneous promise creation as proof of contention.
- False rollback confidence → induce a real insert failure after allocation, for example by invoking the repository with a nonexistent owner to exercise the foreign key. Check the exact error cause and persisted counts independently. Force a cross-event key collision with an uncommitted competing insert and observe its unique-index wait.
- Breaking older clients that omit the key → publish the required header and response examples before UI integration. No booking client currently exists.

## Migration Plan

No database deployment is required. Deliver API and contracts together. Smoke-test a creation, identical replay and changed-payload conflict against isolated storage. If rollback is necessary, disable the new route or revert its code while preserving all committed bookings and inventory. Never restore seats by deleting records.
