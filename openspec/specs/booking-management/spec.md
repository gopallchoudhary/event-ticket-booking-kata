# booking-management Specification

## Purpose

Let customers review their own bookings and cancel eligible bookings before the event starts while keeping seat counts and historical prices correct.

## Requirements

### Requirement: MGMT-01 Private booking access

`GET /api/bookings/me` and `POST /api/bookings/:id/cancel` MUST use the verified session owner under AUTH-06 for both USER and ADMIN. Neither role may act for another account. Responses MUST use `Cache-Control: no-store`. Cancellation MUST require the configured Origin and `X-CSRF-Protection: 1`. Errors MUST use the existing safe error envelope without booking details, keys, credentials or internal diagnostics.

#### Scenario: Require a live session on both paths

- **GIVEN** an otherwise valid request with missing, forged, expired or revoked access credentials
- **WHEN** a caller reads history or requests cancellation with valid browser proof
- **THEN** `401 UNAUTHENTICATED` returns no booking data and changes no state
- **AND** a refresh cookie alone does not grant access

#### Scenario: Protect a credentialed browser request

- **GIVEN** the configured browser origin
- **WHEN** it preflights cancellation with Content-Type and X-CSRF-Protection
- **THEN** `204` permits credentials, the exact origin, POST and both headers without mutation
- **AND** a different origin receives no origin grant and a cancellation with missing or incorrect Origin or CSRF proof returns `403 CSRF_REJECTED` without changes

#### Scenario: Keep foreign and absent bookings indistinguishable

- **GIVEN** a caller, another user's confirmed or cancelled booking and an unused valid booking UUID
- **WHEN** the caller attempts to cancel either UUID, including as an ADMIN
- **THEN** both responses have identical `404 BOOKING_NOT_FOUND` status and body, with no indication of event, owner, status or time and no writes

### Requirement: MGMT-02 Complete owner history

`GET /api/bookings/me` SHALL return `200` with `{ "bookings": [...] }` containing only the caller's bookings, newest `bookedAt` first then descending booking UUID. Each item MUST contain the BOOK-03 fields plus `canCancel` and an `event` object containing only current `id`, `eventCode`, `name`, `venue`, `category` and `dateTime`. All statuses and event dates MUST remain visible, including cancelled bookings after event soft deletion.

#### Scenario: Separate owners and order tied records

- **GIVEN** two users with interleaved bookings, including two of one owner's bookings at the same instant
- **WHEN** each requests history without supplying an identity
- **THEN** each sees exactly their own records once in the specified order, including bookings for started events
- **AND** a third user with no bookings receives `200` with `{"bookings":[]}`

#### Scenario: Preserve the original transaction after event changes

- **GIVEN** two tickets booked at `"19.99"` each before a venue, start and price change
- **WHEN** the owner reads history before and after cancellation and subsequent soft deletion
- **THEN** the event summary reflects the revised venue and start, its id matches eventId, and the unit price, total `"39.98"`, quantity and original bookedAt remain unchanged
- **AND** the cancelled row keeps its cancellation timestamp, even when the public catalog no longer lists the event

### Requirement: MGMT-03 Current cancellation eligibility

History MUST calculate `canCancel` at a common read instant. It is true exactly for a CONFIRMED booking of a non-deleted event whose current start is strictly later than that instant. Cancellation MUST independently decide eligibility using the latest committed schedule and authoritative time after all relevant lock waits. Equality with the start MUST be rejected.

#### Scenario: Display an advisory value

- **GIVEN** confirmed bookings for a future event with no available seats and for events starting now or already started, plus a cancelled future booking
- **WHEN** the owner reads history
- **THEN** only the confirmed future booking has `canCancel=true`
- **AND** reading history leaves booking rows and inventory unchanged

#### Scenario: Apply a revised start immediately

- **GIVEN** a confirmed booking and an administrator who changes the start to another future instant
- **WHEN** the owner reads history or attempts cancellation after that change commits
- **THEN** the new start governs both operations, whether the event moved earlier or later
- **AND** a previous true hint does not allow cancellation if the effective start has been reached while waiting

### Requirement: MGMT-04 Whole-booking cancellation

`POST /api/bookings/:id/cancel` SHALL accept a booking UUID with no payload or an empty JSON object and require no idempotency key. A successful cancellation MUST return `200` with the updated BOOK-03 object after commit. It MUST change CONFIRMED to CANCELLED, record the decision instant as `cancelledAt` and restore exactly the stored quantity in the same transaction. Capacity, original prices, identity, quantity, bookedAt and the original key MUST be preserved.

#### Scenario: Release all tickets once

- **GIVEN** a future event with six seats, one available, a caller's three-ticket booking and another user's two-ticket booking
- **WHEN** the owner cancels their booking before the start
- **THEN** the returned record and stored row agree on CANCELLED and the UTC cancellation timestamp, capacity remains six and availability becomes four
- **AND** the other booking remains confirmed and the caller's next history read shows `canCancel=false`

#### Scenario: Preserve creation replay semantics

- **GIVEN** an owner who cancelled a booking and whose event was subsequently soft-deleted
- **WHEN** the owner repeats the original create request with its original key
- **THEN** BOOK-05 returns `200` with the same cancelled record and original prices
- **AND** the key remains reserved, no seats change and no booking is reinstated

### Requirement: MGMT-05 Refuse invalid or ineligible operations

Both management paths MUST reject unsupported query fields. Cancellation MUST reject malformed IDs and supplied business fields. For an owned record, an already cancelled status MUST take precedence over schedule or deletion checks. A confirmed booking at or after the event start MUST be refused. All rejections MUST preserve stored booking and event state.

#### Scenario: Reject an attempted override or partial cancellation

- **GIVEN** a signed-in owner with valid proof for writes
- **WHEN** either URL includes a query field such as userId, the booking ID is malformed or cancellation JSON supplies tickets, userId, eventId, status or any other field
- **THEN** the API returns `400 VALIDATION_ERROR`
- **AND** malformed JSON returns `400 INVALID_JSON` and a nonempty body of unsupported media type returns `415 UNSUPPORTED_MEDIA_TYPE`

#### Scenario: Distinguish a repeat from a late first attempt

- **GIVEN** an owned cancelled booking and an owned confirmed booking
- **WHEN** cancellation is requested again for the cancelled one, including after event start or soft deletion
- **THEN** `409 BOOKING_ALREADY_CANCELLED` preserves its first cancellation time
- **AND** a first attempt on the confirmed booking at or after start returns `409 EVENT_ALREADY_STARTED` with no cancellation timestamp or seat release

### Requirement: MGMT-06 Consistent inventory under contention

Every committed operation SHALL preserve `seatsAvailable = totalSeats - sum(confirmed tickets)`. Only the operation completing the conditional transition may restore seats. Concurrent outcomes MUST correspond to a valid order of complete operations, with no double release or lost updates.

#### Scenario: Race two cancellations

- **GIVEN** a two-ticket confirmed booking at a future sold-out event and normal database availability
- **WHEN** the owner sends two overlapping cancellations
- **THEN** one returns `200` and one `409 BOOKING_ALREADY_CANCELLED`, exactly two seats become available and the stored timestamp matches the success

#### Scenario: Race a new booking or a capacity increase

- **GIVEN** four seats, all booked, including a two-ticket booking being cancelled
- **WHEN** a new two-ticket booking competes with cancellation
- **THEN** booking first returns `409 INSUFFICIENT_SEATS` and two seats remain after cancellation, or cancellation first permits the new booking and zero seats remain
- **AND** in a separate trial adding three seats concurrently with cancellation leaves seven total and five available in either order

#### Scenario: Coordinate deletion with the last cancellation

- **GIVEN** the only confirmed booking is eligible for cancellation
- **WHEN** the owner cancels while an administrator tries to delete the event
- **THEN** deletion before cancellation is rejected under EVT-07, or deletion after cancellation succeeds
- **AND** both outcomes retain the cancelled history and restore the booked quantity once

### Requirement: MGMT-07 Failure recovery

Aborted cancellations MUST roll back both the status change and any inventory write. Missing configuration, unavailable storage and exhausted transaction budgets MUST return a safe `503`. A history failure MUST never be presented as an empty list. A client uncertain whether cancellation committed MUST be able to determine the current status through history.

#### Scenario: Fail between the two writes

- **GIVEN** an eligible booking whose seat restoration fails after the status transition
- **WHEN** the transaction aborts unexpectedly
- **THEN** `500 INTERNAL_ERROR` leaves the booking confirmed, cancelledAt null and inventory unchanged
- **AND** a subsequent valid request after recovery can release the tickets once

#### Scenario: Handle unavailable storage and ambiguous outcomes

- **GIVEN** missing storage, missing authentication configuration with storage present or a cancellation blocked past its lock budget
- **WHEN** the request cannot complete
- **THEN** storage and timeout failures return `503 EVENTS_UNAVAILABLE`, missing auth configuration returns `503 AUTH_UNAVAILABLE` and aborted attempts release all locks without changes
- **AND** if only the response was lost after commit, history shows CANCELLED and a repeat returns `409` without restoring again
