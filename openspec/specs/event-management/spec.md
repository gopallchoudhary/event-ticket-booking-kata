# event-management Specification

## Purpose

Provide a public catalog of active events for browsing and searching alongside concurrency-safe, administrator-only event creation, metadata updates, seat additions, and restricted soft deletion.

## Requirements

### Requirement: EVT-01 Public active event catalog

`GET /api/events` and `GET /api/events/search` SHALL share a public, read-only contract without inventory locks. Both MUST return the same ordered public events for the same filters and catalog state. By default only non-deleted events with a start strictly after the current time qualify, including sold-out events. `includePast=true` removes only the time cutoff. Malformed filters MUST return `400 VALIDATION_ERROR`.

#### Scenario: Filter upcoming active events

- **GIVEN** active upcoming events, an active past event, and a soft-deleted event
- **WHEN** an anonymous caller requests `GET /api/events` filtered by `category` and case-insensitive search `q`
- **THEN** `200` returns only matching non-deleted upcoming events ordered deterministically by event start time and identifier with zero database row locks acquired

#### Scenario: Include past events explicitly and reject bad queries

- **GIVEN** active past and upcoming events
- **WHEN** a caller passes `includePast=true`, or passes an unknown category, reversed date bounds, or unknown query parameter
- **THEN** `includePast=true` returns matching active past and upcoming events, while invalid query inputs return `400 VALIDATION_ERROR`

#### Scenario: Browse anonymously on both paths

- **GIVEN** available storage, no auth configuration, two upcoming events at the same instant including one sold out, one later event, a started event and a deleted event
- **WHEN** a visitor requests each path without filters
- **THEN** each returns `200` and the same `{ "events": [...] }` public list ordered by ascending `dateTime` then ascending `id`, with only the three upcoming non-deleted events and unchanged inventory

#### Scenario: Preserve event detail routing and availability errors

- **GIVEN** an active event and configured storage
- **WHEN** the caller requests `/api/events/search`, the event UUID path and a malformed ID path other than `search`
- **THEN** the first returns a list, the second a single event and the last `400 VALIDATION_ERROR`
- **AND** without storage, both catalog paths return `503 EVENTS_UNAVAILABLE` without internal details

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

Event administration (creation, metadata updates, capacity additions and deletion) MUST enforce configured `Origin` and `X-CSRF-Protection: 1` headers (`403 CSRF_REJECTED`) before dispatch and verify authenticated `ADMIN` privileges (`401 UNAUTHENTICATED` / `403 FORBIDDEN`). Missing database or authentication availability MUST fail closed (`503`) without leaking internal details. Self-booking is governed by BOOK-01.

#### Scenario: Block forged CSRF, anonymous callers, and USER roles

- **GIVEN** an untrusted origin or missing CSRF proof, an anonymous request, and an authenticated `USER` session
- **WHEN** each invokes `POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, or `DELETE /api/events/:id`
- **THEN** CSRF failures return `403 CSRF_REJECTED`, unauthenticated requests return `401 UNAUTHENTICATED`, and `USER` callers return `403 FORBIDDEN` with all event rows unchanged

#### Scenario: Fail closed when dependencies are unavailable

- **GIVEN** an API instance started without database or auth configuration or experiencing a database outage
- **WHEN** event administration operations execute
- **THEN** requests return `503 EVENTS_UNAVAILABLE` (or `503 AUTH_UNAVAILABLE`) with zero stack traces or database strings exposed

### Requirement: EVT-09 Field-specific event matching

Both catalog paths SHALL match trimmed `name` and `venue` as case-insensitive literal substrings of their respective fields. The existing `q` MUST match a literal substring of any of name, venue or event code, ignoring case. All supplied filters MUST hold together, with `category` matching its uppercase enum value exactly.

#### Scenario: Distinguish name and venue from general search

- **GIVEN** three upcoming events containing “Jazz” exclusively in their name, venue or event code respectively
- **WHEN** a visitor separately supplies `name= jAzZ `, `venue=JAZZ` or `q=jazz`
- **THEN** the first returns only the name match, the second only the venue match and the third all three

#### Scenario: Treat pattern characters literally

- **GIVEN** events named “100% Live” and “100X Live” at venues “A_B!” and “A1B!” respectively
- **WHEN** the visitor searches separately by name containing `%` and venue containing `_B!`
- **THEN** each search returns only the first event

### Requirement: EVT-10 Inclusive catalog ranges

Both paths SHALL filter event start instants by optional timezone-aware ISO `from` and `to` bounds and current unit prices by optional `minPrice` and `maxPrice`. Each bound MUST be inclusive and independent. Equal bounds MUST select exact matches. An empty intersection MUST return `200` with `{ "events": [] }`.

#### Scenario: Compare prices exactly across digit lengths and at zero

- **GIVEN** matching upcoming events priced `0.00`, `9.99`, `10.00` and `10.01`
- **WHEN** separate searches specify only `minPrice=10`, only `maxPrice=0` or both `minPrice=10.0` and `maxPrice=10.00`
- **THEN** the first includes just the two prices at or above ten, the second only the free event and the third only `10.00`

#### Scenario: Intersect text, category, time and price

- **GIVEN** an upcoming `CONCERT` called “Jazz Night” at “Civic Hall” with code `JN-7` at `18:00Z` priced `20.00`, and alternatives each failing one criterion
- **WHEN** a visitor supplies `q=JN-7`, `name=jazz`, `venue=hall`, `category=CONCERT`, `minPrice=15`, `maxPrice=20` and the same day's `from` and `to` at `18:00Z` and `19:00+01:00` as full timestamps
- **THEN** only that concert qualifies, including both time endpoints and the price ceiling
- **AND** changing the venue filter to an absent venue returns an empty list

### Requirement: EVT-11 Invalid search filters

Both paths MUST reject malformed, repeated or unknown parameters and reversed ranges with `400 VALIDATION_ERROR` and no changes to events or inventory. Trimmed `name` and `venue` MUST contain 1–160 and 1–200 Unicode code points respectively. Trimmed price bounds MUST use unsigned decimal digits without redundant leading zeros and at most two fractional digits, following the existing event price format.

#### Scenario: Reject invalid text and parameter shapes

- **GIVEN** available storage
- **WHEN** a request supplies a blank name or venue, a 161-character name, a 201-character venue, a NUL in either field, repeated `venue` parameters or an unknown key
- **THEN** each request fails validation without returning a partial list
- **AND** names of length 160 and venues of length 200 are accepted, while a blank `q` retains its existing omitted-filter behaviour

#### Scenario: Reject invalid ranges without rounding

- **GIVEN** available storage
- **WHEN** a price bound is blank, `-1`, `01`, `1.`, `1.005`, `1e2` or `NaN`, or the minimum is `10` and maximum `9.99`
- **THEN** each request returns `400 VALIDATION_ERROR`
- **AND** a timezone-free timestamp, reversed dates, `category=concert` or `includePast=yes` also fails validation
