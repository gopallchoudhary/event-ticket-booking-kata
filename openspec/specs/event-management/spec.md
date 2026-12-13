# event-management Specification

## Purpose

Provide a public catalog of active events for browsing and searching alongside concurrency-safe, administrator-only event creation, metadata updates, seat additions, and restricted soft deletion.

## Requirements

### Requirement: EVT-01 Public active event catalog

GET /api/events SHALL return active non-deleted events without requiring authentication or acquiring inventory locks, supporting optional search (`q`), category filtering, date bounds, and an `includePast` toggle (default false). Malformed query filters MUST return `400 VALIDATION_ERROR`.

#### Scenario: Filter upcoming active events

- **GIVEN** active upcoming events, an active past event, and a soft-deleted event
- **WHEN** an anonymous caller requests `GET /api/events` filtered by `category` and case-insensitive search `q`
- **THEN** `200` returns only matching non-deleted upcoming events ordered deterministically by event start time and identifier with zero database row locks acquired

#### Scenario: Include past events explicitly and reject bad queries

- **GIVEN** active past and upcoming events
- **WHEN** a caller passes `includePast=true`, or passes an unknown category, reversed date bounds, or unknown query parameter
- **THEN** `includePast=true` returns matching active past and upcoming events, while invalid query inputs return `400 VALIDATION_ERROR`

### Requirement: EVT-02 Single active event retrieval

GET /api/events/:id SHALL return `200` with the public event details for an active non-deleted event without requiring authentication or locking rows. Soft-deleted or unknown event identifiers MUST return `404 EVENT_NOT_FOUND`, and malformed UUID parameters MUST return `400 VALIDATION_ERROR`.

#### Scenario: Fetch active, deleted, and malformed event identifiers

- **GIVEN** an active event, a soft-deleted event, and an unused UUID
- **WHEN** an anonymous caller requests `GET /api/events/:id` for each and for a non-UUID string
- **THEN** only the active event returns `200`, the deleted and unknown IDs return `404 EVENT_NOT_FOUND`, and the malformed ID returns `400 VALIDATION_ERROR`

### Requirement: EVT-03 Administrator event creation

POST /api/events MUST authorize only an authenticated `ADMIN` with valid `Origin` and `X-CSRF-Protection: 1` headers and `application/json` payload, validating normalized text fields, category, nonnegative two-decimal price, positive integer capacity, and future `dateTime`, initializing `seatsAvailable` equal to `totalSeats` and returning `201`.

#### Scenario: Create an event with exact price and future boundary check

- **GIVEN** an authenticated `ADMIN` submitting valid event metadata with `totalSeats` `50` and `ticketPrice` `24.5`
- **WHEN** `POST /api/events` runs with valid CSRF headers
- **THEN** `201` returns the stored event with normalized `eventCode`, `ticketPrice` `"24.50"`, `totalSeats` `50`, and `seatsAvailable` `50`

#### Scenario: Reject non-future dateTime or invalid price/seat input

- **GIVEN** an authenticated `ADMIN` submitting `dateTime` equal to or earlier than the current time, excess price precision `10.125`, `totalSeats` `0`, or unknown body fields
- **WHEN** `POST /api/events` validates the payload
- **THEN** `400 VALIDATION_ERROR` is returned with zero persisted rows

### Requirement: EVT-04 Normalized event code reservation

Event creation and updates MUST reserve `eventCode` uniquely ignoring case and surrounding spaces across all active and soft-deleted events. Sequential or concurrent collisions MUST return `409 EVENT_CODE_TAKEN` and leave all persisted events unchanged.

#### Scenario: Reject duplicate codes sequentially and concurrently

- **GIVEN** an existing active or soft-deleted event with code `CONF-1` and two simultaneous creation requests attempting ` conf-1 `
- **WHEN** creation or update submits a case-and-space variant of an existing code or contends concurrently for a new code
- **THEN** sequential conflicts fail with `409 EVENT_CODE_TAKEN`, at most one concurrent request succeeds (`201`), the loser returns `409 EVENT_CODE_TAKEN`, and stored rows remain consistent

### Requirement: EVT-05 Administrator metadata updates

PATCH /api/events/:id MUST authorize only an authenticated `ADMIN`, update supplied metadata fields (`eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice`) on an active event, and reject payloads supplying `totalSeats`, `seatsAvailable`, unknown fields, empty updates, or non-future `dateTime` with `400 VALIDATION_ERROR`.

#### Scenario: Update metadata without mutating inventory

- **GIVEN** an active event with `totalSeats` `20` and `seatsAvailable` `12`
- **WHEN** an `ADMIN` sends `PATCH /api/events/:id` updating `name` and `ticketPrice`, or separately attempts to overwrite `totalSeats` or `seatsAvailable`
- **THEN** metadata updates return `200` leaving `totalSeats` `20` and `seatsAvailable` `12` intact, while inventory field attempts return `400 VALIDATION_ERROR` unchanged

#### Scenario: Reject updates to deleted or missing events

- **GIVEN** a soft-deleted event ID or unknown event UUID
- **WHEN** an `ADMIN` requests `PATCH /api/events/:id`
- **THEN** `404 EVENT_NOT_FOUND` is returned without modifying database rows

### Requirement: EVT-06 Atomic capacity increases

POST /api/events/:id/seats MUST authorize only an authenticated `ADMIN`, require a strictly positive integral `quantity`, and atomically increment both `totalSeats` and `seatsAvailable` inside a locked transaction while rejecting soft-deleted (`404 EVENT_NOT_FOUND`) or already-started (`409 EVENT_ALREADY_STARTED`) events.

#### Scenario: Concurrent seat additions preserve total delta and bounds

- **GIVEN** an upcoming active event with `totalSeats` `10` and `seatsAvailable` `4`
- **WHEN** two concurrent `POST /api/events/:id/seats` requests add `3` and `5` seats simultaneously
- **THEN** both requests serialize cleanly and return `200`, and committed state holds `totalSeats` `18` and `seatsAvailable` `12` with zero lost updates

#### Scenario: Reject invalid quantities and started events

- **GIVEN** an active event at or past its start timestamp (including after lock wait) or a soft-deleted event
- **WHEN** an `ADMIN` submits `quantity` `0`, `-1`, non-integer `1.5`, or calls `/seats` on a started or deleted event
- **THEN** `400 VALIDATION_ERROR`, `409 EVENT_ALREADY_STARTED`, or `404 EVENT_NOT_FOUND` is returned with `totalSeats` and `seatsAvailable` unchanged

### Requirement: EVT-07 Restricted event soft deletion

DELETE /api/events/:id MUST authorize only an authenticated `ADMIN` and set `deletedAt` atomically (`204`) only when no `CONFIRMED` booking references that event. Events with any `CONFIRMED` booking MUST fail with `409 EVENT_HAS_CONFIRMED_BOOKINGS` leaving `deletedAt` null and `eventCode` reserved.

#### Scenario: Allow soft deletion with only cancelled bookings and block with confirmed bookings

- **GIVEN** an active event having only a `CANCELLED` booking and another active event having a `CONFIRMED` booking
- **WHEN** an `ADMIN` requests `DELETE /api/events/:id` for each
- **THEN** the first succeeds with `204`, hides the event from public catalog reads, and preserves `eventCode` reservation; the second fails with `409 EVENT_HAS_CONFIRMED_BOOKINGS` with `deletedAt` unchanged

#### Scenario: Reject repeated or missing deletion

- **GIVEN** an already soft-deleted event or unknown event UUID
- **WHEN** an `ADMIN` requests `DELETE /api/events/:id`
- **THEN** `404 EVENT_NOT_FOUND` is returned without modifying rows

### Requirement: EVT-08 CSRF, role enforcement, and fail-closed errors

Mutating event routes (`POST`, `PATCH`, `DELETE`) MUST enforce configured `Origin` and `X-CSRF-Protection: 1` headers (`403 CSRF_REJECTED`) before dispatch and verify authenticated `ADMIN` privileges (`401 UNAUTHENTICATED` / `403 FORBIDDEN`). Missing database or authentication availability MUST fail closed (`503`) without leaking internal details.

#### Scenario: Block forged CSRF, anonymous callers, and USER roles

- **GIVEN** an untrusted origin or missing CSRF proof, an anonymous request, and an authenticated `USER` session
- **WHEN** each invokes `POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, or `DELETE /api/events/:id`
- **THEN** CSRF failures return `403 CSRF_REJECTED`, unauthenticated requests return `401 UNAUTHENTICATED`, and `USER` callers return `403 FORBIDDEN` with all event rows unchanged

#### Scenario: Fail closed when dependencies are unavailable

- **GIVEN** an API instance started without database or auth configuration or experiencing a database outage
- **WHEN** event operations execute
- **THEN** requests return `503 EVENTS_UNAVAILABLE` (or `503 AUTH_UNAVAILABLE`) with zero stack traces or database strings exposed
