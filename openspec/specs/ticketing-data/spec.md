# ticketing-data Specification

## Purpose

Preserve account, event and booking history and reject inconsistent writes at the shared persistence boundary.

## Requirements

### Requirement: DATA-01 Stored records and relationships

The database SHALL persist users, sessions, events and bookings with UUID primary keys, timezone-aware timestamps and required references from sessions to users and from bookings to users and events. It MUST reject missing parents and prevent physical parent deletion while dependent rows exist.

#### Scenario: Round-trip linked records

- **GIVEN** a user, two independent sessions, an event and a booking for that user and event
- **WHEN** they are committed and retrieved through another connection
- **THEN** their identifiers and references match and offset timestamps represent the same instants

#### Scenario: Reject orphaning

- **GIVEN** valid linked records
- **WHEN** a write references an unknown user or event, or deletes a referenced parent
- **THEN** the database rejects the operation and preserves the original records

### Requirement: DATA-02 User and session integrity

User roles MUST be limited to `USER` and `ADMIN` with a default of `USER`. The database SHALL enforce unique emails ignoring case and surrounding spaces, and globally unique active refresh token hashes. Only password, active refresh token hash and retired refresh token hashes within the session record may hold credential digests, and an active refresh token hash MUST NOT simultaneously appear in that session's retired digest list.

#### Scenario: Default role and email uniqueness

- **GIVEN** a user inserted without a role with email `one@example.test`
- **WHEN** another insert or update attempts ` ONE@example.test `
- **THEN** the write fails and the original user retains the email and role `USER`

#### Scenario: Restrict credentials and roles

- **GIVEN** two sessions with distinct active refresh token hashes
- **WHEN** a write duplicates an active hash, places an active hash into the same row's retired digest array or assigns an unsupported user role
- **THEN** that write fails and the existing users and sessions remain unchanged

### Requirement: DATA-03 Event identity and inventory

The database SHALL reserve event codes across all rows ignoring case and surrounding spaces, including soft-deleted rows. It MUST restrict categories to CONCERT, CONFERENCE, SPORTS, THEATRE or OTHER and enforce integer seat counts with `0 <= seatsAvailable <= totalSeats`.

#### Scenario: Reserve an event code after deletion

- **GIVEN** a soft-deleted event with code `LIVE-1`
- **WHEN** an insert or update attempts to use ` live-1 ` on another event
- **THEN** the database rejects it without changing either event

#### Scenario: Check both inventory bounds

- **GIVEN** an event with four total seats
- **WHEN** availability is set to zero or four
- **THEN** both boundary values are accepted
- **AND** separate attempts to store minus one, five, a negative total or an unsupported category fail without changing the last valid row

### Requirement: DATA-04 Exact monetary values

The database MUST reject negative, non-finite or excess-precision amounts in event prices, booking unit prices and booking totals. It SHALL accept zero and positive decimals with at most two fractional digits. Each stored total MUST equal the booking unit price times the ticket count.

#### Scenario: Preserve a price snapshot

- **GIVEN** three tickets recorded at 19.99 each with a total of 59.97
- **WHEN** the event price changes to zero
- **THEN** the stored booking still reads 19.99 per ticket and 59.97 total

#### Scenario: Reject invalid amounts without rounding

- **GIVEN** an otherwise valid write
- **WHEN** an amount is negative, non-finite, has excess fractional digits such as 1.005, or the total differs by one cent from the product
- **THEN** the database rejects the write and persists no rounded or partial result

### Requirement: DATA-05 Booking consistency

The database SHALL require positive integral ticket counts and a status of `CONFIRMED` or `CANCELLED`. A cancellation timestamp MUST be present exactly when cancelled. A cancelled record MUST retain its user, event, quantity and booking price history through event soft deletion.

#### Scenario: Retain cancelled history

- **GIVEN** a cancelled booking with a cancellation timestamp
- **WHEN** its event is soft-deleted
- **THEN** the linked booking and its historical values remain readable

#### Scenario: Reject invalid booking states

- **GIVEN** an otherwise valid booking
- **WHEN** an insert or update supplies zero or negative tickets, an unknown status or an inconsistent cancellation timestamp
- **THEN** the write fails with no partial record or mutation

### Requirement: DATA-06 Per-user booking keys

The database SHALL require an idempotency key and permit at most one booking per user and exact key across events and statuses, including simultaneous inserts.

#### Scenario: Concurrent duplicate

- **GIVEN** two independent transactions inserting otherwise valid bookings for the same user and key
- **WHEN** the second insert contends with the uncommitted first insert and the first commits
- **THEN** the second fails with a uniqueness conflict and exactly one matching row persists

#### Scenario: Scope uniqueness to the user

- **GIVEN** an existing cancelled booking
- **WHEN** another user reuses the key or the same user supplies a different key
- **THEN** each distinct pair can be stored
- **AND** the original user cannot reuse the original key even for another event
