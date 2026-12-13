# Design

## Context

The existing booking route is mounted inside the events router. Its guards require a creation key and a ticket count. The new endpoints live under `/api/bookings` and take neither input. Existing `bookingDto` is strict, `PrismaBookings` uses a transaction writer, and its current replay lookup already includes cancelled rows. The only cancelled replay fixture today updates status manually.

## Goals / Non-Goals

**Goals**

Keep identity server-derived, history consistent within a read and cancellation serializable with existing inventory operations under Read Committed. Keep both routes usable with the current cookie client.

**Non-Goals**

No new database tables, event snapshot columns, generic repository layer, checkout locks or cancellation tokens. Do not change the event catalog, original booking response, session policy or upcoming frontend work.

## Decisions

### Route private operations independently

Mount the management router at `/bookings` in `apps/api/src/routes/index.ts`. Register no-store and configured credentialed CORS before JSON parsing and route dispatch. Reuse `createCors` for GET and POST with Content-Type and X-CSRF-Protection. Keep the existing creation route under `/events` and preserve its distinct preflight. Reusing the event router's relative paths would incorrectly expose management under `/api/events/bookings`.

Use the booking module as composition root for the new controller, service and repository with the existing session resolver, cookie parser and `protect` without an ADMIN restriction. Derive the owner exclusively from `res.locals.user`. GET needs a valid session but no CSRF proof. POST also uses `requireCsrfAndOrigin`. Preserve the availability branches, malformed JSON handler and safe error envelope. Extend centralized storage error mapping to the new URL prefix. Keep the existing `EVENTS_UNAVAILABLE` code for storage consistency with booking creation.

Use shared strict Zod contracts. Reject unsupported query fields on both paths. Validate cancellation UUIDs and normalize case. Permit a bodyless POST or `{}`. Reject a nonempty unsupported media type using request framing and content type before treating an unparsed payload as absent. Do not require JSON on an empty request or accept client-supplied owner, quantity, status or decision time. Reuse `bookingDto` for cancellation and creation. Define history as a strict `bookings` array envelope, with each entry extending the public booking fields by `event` and `canCancel`. Preserve the cancellation timestamp refinement when composing schemas. Project the six event fields from the event contract. Do not spread raw rows into responses.

### Keep the interfaces focused

Use a class-based management controller depending on a `BookingManagementService` interface. A concrete service implements it with constructor-injected, service-owned history and cancellation ports. A concrete Prisma implementation can satisfy both ports. Prefer focused interfaces over widening the allocation-only `BookingRepository`, which would force unrelated methods into existing test fakes. Keep type definitions, eligibility policy and domain errors in `packages/services`, browser-safe wire validation in `packages/contracts`, and SQL and transaction orchestration in `packages/repositories`. Reuse the existing error map and extract shared snapshot mapping and bounded write retry logic only as needed. Keep the same class-based wiring and package dependency direction as booking creation.

### Query a single history snapshot

Issue one parameterized, owner-filtered SELECT joining bookings to events by the restrictive event foreign key. Select explicit columns, including the deletion flag for eligibility only. Avoid the public catalog's upcoming and soft-delete predicates. Order by bookedAt DESC and id DESC, compatible with the existing userId/bookedAt/id index. The primary keys support lookup and the eventId/status index supports the deletion check. No new index is justified.

Use one database statement timestamp for the entire read. Pass it with the rows to the pure eligibility rule, which compares the effective start strictly against that instant at millisecond precision and requires CONFIRMED and an active event. Test the predicate directly at equality. Format stored numeric amounts as exact two-decimal strings and dates as UTC. Read mutable event details from the event row and money from the booking. One query prevents an event-per-booking lookup and gives each response a consistent view without inventory row locks.

### Decide cancellation after both locks

A read-time hint can become stale even during one request. Use the existing guarded `createDbWrite(db, "booking")` transaction boundary and parameterized SQL. Keep the ownership check and transition within one repository operation. Never release inventory on the strength of an earlier service read.

1. Inside the transaction, look up only the event ID with both booking ID and owner ID. This first lookup takes no row lock. Return the same missing-booking failure for zero rows regardless of caller role. It is safe to locate the event this way because no supported operation transfers a booking to another event.
2. Lock the event by its primary key with `FOR UPDATE`, including a soft-deleted event. Then lock the booking with `FOR UPDATE` constrained by booking, event and owner IDs. Recheck existence and status under the locks. A missing owner match returns 404. An already cancelled record returns the repeat conflict, including after start or deletion. A confirmed booking on a deleted event violates EVT-07 and must fail closed without restoring inventory.
3. After both lock acquisitions, sample PostgreSQL `clock_timestamp()` once, truncated to milliseconds as for booking. Use that value for the strict comparison with the locked event's latest dateTime and for cancelledAt. Prefer a fresh statement with one materialized instant over transaction-start time or the projection of a locking query. An event rescheduled earlier or later immediately changes eligibility. A decision strictly before start remains valid if commit finishes later.
4. Perform an owner- and event-scoped conditional UPDATE from CONFIRMED to CANCELLED guarded by the active event and strict cutoff. Return the persisted booking, including tickets and cancelledAt. Distinguish a missed cutoff from an unexpected zero-row outcome using the same sampled instant. Do not restore anything without a returned transition. Leave the user, event, bookedAt, historical amounts and idempotency key untouched.
5. Increment only seatsAvailable on the locked event by the returned quantity. Require one affected event. Abort the entire transaction on a missing update, constraint violation or unexpected mapping error. Return the BOOK-03 response only after commit. No cancellation path inserts or deletes a booking.

Acquiring the booking lock first would invert the order used by event operations. The event-first order serializes cancellation with allocation, seat addition, schedule updates and restricted deletion. Explicitly waiting for the booking lock before sampling time also covers a booking-only blocker. At Read Committed the second caller sees the committed transition after waiting. Availability increases by exactly the decrease in confirmed demand. The existing bounded inventory CHECK provides a second line of defence.

### Bound failures and recover lost responses

Use the existing booking limits of 2 seconds for acquisition, 5 seconds for a transaction and 1 second for a local lock wait. Retry only a confirmed deadlock or serialization abort once, rerunning the entire operation with fresh locks and cutoff. No automatic retry on an ambiguous acknowledgement, timeout, domain rejection or unrelated constraint failure. A failed transaction releases locks and rolls back both updates. Keep errors sanitized and use MGMT-01, MGMT-05 and MGMT-07 for public results. After an uncertain response, reload history. A committed cancellation remains visible and another attempt returns the repeat conflict. BOOK-05 creation replay remains a separate operation.

## Risks / Trade-offs

- Leaking records between users → owner predicates on every booking lookup and mutation, identical error bodies, and Supertest comparisons for USER and ADMIN callers. Test missing authentication separately from a wrong owner.
- A stale cancellation hint → label it as advisory in OpenAPI and test a real request spanning a revised start. Exercise separate waits on the event and booking rows.
- A false concurrency pass → use independent database connections, a known blocker, observed PostgreSQL blocking relationships, bounded deadlines and cleanup in finally blocks. Reuse `trial`, `inventory` and the controlled writer pattern in the API integration tests. Check persisted results after both operations settle, including a count of CONFIRMED tickets. Promise scheduling alone cannot prove overlap.
- A partial cancellation → in a guarded test-only writer, set availability to total capacity for the unique booked event inside the same uncommitted test transaction immediately before invoking the real cancellation callback. Restoring a positive quantity must violate `valid_inventory`. Verify the exact database cause, unchanged committed rows after rollback and a successful retry. Do not disable constraints or commit the inconsistent setup.
- Large histories → return the complete ordered list for this assessment. Revisit pagination if actual data volume warrants a contract change.

## Migration Plan

Deploy API and public contracts together. No data rewrite, secret, migration or external service is needed. Verify existing booking creation and replay through the same release. Roll back by reverting the new API surface while retaining committed cancellations, timestamps and restored inventory. The existing creation contract already recognizes cancelled replays.
