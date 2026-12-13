# api-operations Specification

## Purpose

Let operators check whether the API is alive and can reach its data, and give callers safe, predictable responses when requests fail.

## Requirements

### Requirement: HTTP-01 Independent liveness

An unauthenticated `GET /api/health` SHALL return HTTP 200 and JSON `{"status":"ok"}` without querying storage, setting cookies or changing state.

#### Scenario: Clean or disconnected startup

- **GIVEN** a running API with missing database settings or an unavailable database
- **WHEN** an anonymous caller checks liveness
- **THEN** the caller receives the same 200 response as with a connected database and no database request is attempted

### Requirement: HTTP-02 Database readiness

An unauthenticated `GET /api/ready` SHALL return 200 and JSON `{"status":"ready"}` only after a successful read-only check of all four application tables. Otherwise it SHALL return 503 and JSON `{"status":"unavailable"}`. The response MUST prevent caching and reveal no connection details.

#### Scenario: Migrated empty database

- **GIVEN** the selected database has all four migrated tables with no rows
- **WHEN** a caller checks readiness
- **THEN** it returns 200 with the ready body and no stored data changes

#### Scenario: Unavailable dependency

- **GIVEN** no configuration, a refused connection, an unreadable or missing table, or a check that exceeds the two-second probe budget
- **WHEN** the caller checks readiness
- **THEN** it receives the 503 body without a stack trace, credentials or database metadata
- **AND** the API remains live and never creates tables or runs migrations

#### Scenario: Recover without restarting

- **GIVEN** a configured database becomes unavailable after a successful probe
- **WHEN** a probe fails and database access is then restored
- **THEN** the failed probe reports 503 and the next successful probe reports 200 without restarting the API

### Requirement: HTTP-03 Safe API errors

Failures for malformed JSON, unknown API routes and unexpected request errors SHALL return JSON with an `error` object containing a stable `code` and a nonempty safe `message`. Responses MUST omit submitted payloads, secrets, stack traces and underlying error details.

#### Scenario: Reject malformed JSON

- **GIVEN** a request with JSON content type and syntactically invalid JSON
- **WHEN** the API processes the body
- **THEN** it returns 400 with code `INVALID_JSON` before dispatch and leaves storage unchanged

#### Scenario: Unknown API path

- **GIVEN** an unregistered path under `/api`
- **WHEN** the client sends a valid request
- **THEN** it receives 404 with code `NOT_FOUND` and no stored state changes

#### Scenario: Unexpected handler failure

- **GIVEN** a handler rejects with an internal error containing a private marker
- **WHEN** the API handles that failure before sending headers
- **THEN** the client receives 500 with code `INTERNAL_ERROR`, the marker is absent from the response and logs, and subsequent health checks succeed
