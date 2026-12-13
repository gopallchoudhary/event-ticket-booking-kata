# ticket-booking Specification

## Purpose

Let an authenticated customer confirm general-admission tickets at the current price while protecting inventory and preventing duplicate bookings on retry.

## Requirements

### Requirement: BOOK-01 Authenticated self-booking

`POST /api/events/:id/book` MUST accept both authenticated roles under AUTH-06 and AUTH-07, derive ownership solely from the current session and require the configured Origin and `X-CSRF-Protection: 1`. Booking responses MUST use `Cache-Control: no-store`. Failed requests MUST reveal no credentials, retry keys, driver details or stacks.

#### Scenario: Permit a browser to send the required headers

- **GIVEN** the configured browser origin
- **WHEN** it preflights a booking POST requesting Content-Type, X-CSRF-Protection and Idempotency-Key
- **THEN** `204` permits credentials, that exact origin, POST and all three headers without authentication or mutation
- **AND** a different origin receives no origin grant

#### Scenario: Book only for the signed-in customer

- **GIVEN** a USER and an ADMIN with active sessions and adequate seats
- **WHEN** each submits a valid booking
- **THEN** each receives `201` for a separate booking owned by that caller
- **AND** neither caller can select another owner

#### Scenario: Reject unauthorised requests including replays

- **GIVEN** a well-formed request with a fresh or previously successful key
- **WHEN** the origin or CSRF proof is absent or wrong
- **THEN** the result is `403 CSRF_REJECTED`
- **AND** with valid proof but a missing, invalid, expired or revoked access session the result is `401 UNAUTHENTICATED`, with no booking disclosed or state change in either case

### Requirement: BOOK-02 Strict booking input

The API SHALL require a valid event UUID, a JSON object containing only `tickets` as a number representing an integer from 1 through 2147483647 and exactly one `Idempotency-Key` header. The parsed key MUST be 1–128 visible ASCII characters excluding comma, compared case-sensitively. Validation errors MUST leave bookings and inventory unchanged.

#### Scenario: Reject invalid quantities and untrusted fields

- **GIVEN** an authenticated caller with valid browser proof
- **WHEN** the ID is malformed, tickets are absent, null, a string, boolean, zero, negative, fractional or above the limit, or an extra field such as userId, price or status is supplied
- **THEN** the result is `400 VALIDATION_ERROR`
- **AND** malformed JSON returns `400 INVALID_JSON` and a non-JSON media type returns `415 UNSUPPORTED_MEDIA_TYPE`

#### Scenario: Require an unambiguous key

- **GIVEN** an otherwise valid request
- **WHEN** the key is missing, blank, repeated, comma-separated, contains internal spaces or exceeds 128 characters
- **THEN** the API returns `400 VALIDATION_ERROR`
- **AND** valid keys of lengths 1 and 128 pass validation

### Requirement: BOOK-03 Atomic confirmation and historical prices

A new successful request MUST commit exactly one `CONFIRMED` booking and deduct exactly its quantity from available seats without changing capacity. `201` MUST return a single object with `id`, `userId`, `eventId`, `tickets`, `ticketUnitPrice`, `totalPrice`, `status`, `bookedAt` and `cancelledAt` only. Prices SHALL be exact two-decimal strings, with total equal to the booking-time unit price times quantity. Timestamps MUST use UTC ISO 8601 or null for an absent cancellation.

#### Scenario: Fill the remaining capacity exactly

- **GIVEN** a future event with four available tickets at 19.99
- **WHEN** the caller books four
- **THEN** the row and response agree on booking and owner IDs, event, four tickets, `CONFIRMED`, unit price `"19.99"`, total `"79.96"`, booking time and null cancellation time
- **AND** zero seats remain and a later price change preserves both stored amounts

#### Scenario: Book a free event

- **GIVEN** a future event priced at zero with seats available
- **WHEN** the caller books one
- **THEN** both prices are `"0.00"` and availability falls by one

### Requirement: BOOK-04 Eligibility at allocation

For a new operation the event MUST exist, be undeleted and start strictly after the authoritative allocation instant sampled after waiting for exclusive access to the event. That instant SHALL be recorded as `bookedAt`. Eligibility MUST use the latest committed start and inventory. Failures MUST leave inventory and bookings unchanged.

#### Scenario: Reject unavailable events and excessive demand

- **GIVEN** a valid fresh request
- **WHEN** the event is unknown or deleted
- **THEN** the API returns `404 EVENT_NOT_FOUND`
- **AND** for an upcoming event, five requested against four remaining or one against zero returns `409 INSUFFICIENT_SEATS`

#### Scenario: Cross the cutoff while waiting

- **GIVEN** a request submitted before the start that must wait for an event change
- **WHEN** access is obtained at or after the effective start, including an earlier revised start
- **THEN** the result is `409 EVENT_ALREADY_STARTED` even if seats remain
- **AND** allocation strictly before the start can succeed even when commit occurs later

### Requirement: BOOK-05 Per-user replay semantics

A committed booking MUST bind the exact key to that user, event UUID and ticket quantity across all statuses. After authentication and input validation, identical retries MUST return `200` with the original booking ID, immutable details and current status before applying new-booking eligibility. A different event or quantity on that key MUST return `409 IDEMPOTENCY_CONFLICT`. Neither outcome may change inventory or bookings.

#### Scenario: Recover a lost response

- **GIVEN** a successful booking that consumed the final seat
- **WHEN** the caller repeats it after a price change or event start
- **THEN** the same booking is returned at its original prices and time, with no second deduction
- **AND** if already cancelled, even after event soft deletion, the response reports `CANCELLED` and its cancellation time without reinstatement

#### Scenario: Separate legitimate intentions and conflicts

- **GIVEN** a booking under key `K` and sufficient remaining inventory
- **WHEN** its owner changes either quantity or event with `K`
- **THEN** the result is a conflict even if the target event is no longer eligible
- **AND** another user with `K` or the same owner with `k` can make a separate booking

#### Scenario: Retry a rejected attempt

- **GIVEN** an insufficient-seats rejection and no committed booking for its key
- **WHEN** an administrator adds enough seats and the caller repeats the request
- **THEN** the result is `201` and only that success binds the key

### Requirement: BOOK-06 Concurrent inventory and retry integrity

Every committed outcome MUST preserve `seatsAvailable = totalSeats - sum(confirmed tickets)` per event. Concurrent requests MUST never overbook, lose seat additions, mix price versions or leave a newly confirmed booking on a deleted event. Starting from consistent inventory, the following outcomes SHALL hold under normal test capacity without infrastructure faults.

#### Scenario: Compete for limited seats using distinct keys

- **GIVEN** separate trials starting with four, four and ten available seats
- **WHEN** two callers each request three, two callers each request two, and twenty callers each request one respectively
- **THEN** exactly one, two and ten bookings succeed respectively, leaving one, zero and zero seats
- **AND** all other requests return `409 INSUFFICIENT_SEATS`

#### Scenario: Race on the same user and key

- **GIVEN** two simultaneous requests with the same owner and key
- **WHEN** both request the same final seat
- **THEN** one returns `201` and one `200` for one booking with a single deduction
- **AND** if the requests instead differ in quantity or event and each is independently eligible, one returns `201` and one `409 IDEMPOTENCY_CONFLICT` with no deduction for the loser

#### Scenario: Coordinate with administrator changes

- **GIVEN** an upcoming event starting with four seats, all available, and no bookings
- **WHEN** booking two overlaps adding three seats, repricing or deletion in separate trials
- **THEN** adding seats leaves seven total and five available, and repricing yields one complete old or new price snapshot with an exact total
- **AND** deletion first yields `404 EVENT_NOT_FOUND` for booking, while booking first yields `409 EVENT_HAS_CONFIRMED_BOOKINGS` for deletion

### Requirement: BOOK-07 Recovery and safe errors

Any aborted booking transaction MUST discard all its writes, including a pending deduction. Unavailable dependencies and exhausted contention retries MUST fail closed. Errors SHALL use `{ "error": { "code": "...", "message": "..." } }`. A lost acknowledgement MUST be recoverable using the same key.

#### Scenario: Fail after the decrement

- **GIVEN** a request whose booking insert fails unexpectedly after inventory deduction
- **WHEN** the transaction aborts
- **THEN** `500 INTERNAL_ERROR` leaves availability unchanged, no booking and no consumed key
- **AND** a subsequent attempt after recovery can succeed once

#### Scenario: Reject unavailable or timed-out work

- **GIVEN** missing storage, missing authentication configuration or a lock wait exceeding the transaction budget
- **WHEN** a valid booking is attempted
- **THEN** the API returns `503 EVENTS_UNAVAILABLE` for storage or contention and `503 AUTH_UNAVAILABLE` for missing authentication with storage present
- **AND** no aborted attempt leaves a deduction, booking or held lock
