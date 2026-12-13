# Spec Delta

## ADDED Requirements

### Requirement: ENV-08 Authentication settings

The API SHALL resolve JWT_ACCESS_SECRET and WEB_ORIGIN together from the selected API file in development or test and only from the process in production. Both absent disables authentication. Partial or malformed settings MUST fail privately before initialization. The validated port and mode result and public probe semantics MUST remain unchanged.

#### Scenario: Disabled authentication

- **GIVEN** both keys are omitted, including a clean checkout
- **WHEN** the API starts and callers address the five known authentication operations
- **THEN** each returns 503 AUTH_UNAVAILABLE with no credentials or writes
- **AND** health returns 200 and readiness depends solely on database availability

#### Scenario: Isolate sources

- **GIVEN** different valid settings in each API file and the process
- **WHEN** the API runs in each supported mode
- **THEN** only the selected source determines which origin is allowed and which key verifies access tokens
- **AND** local modes never fill a missing setting from the process or another file

#### Scenario: Reject invalid settings

- **GIVEN** a single configured key, an explicit blank, a signing key other than 64 hexadecimal digits, or an invalid origin
- **WHEN** the API launches
- **THEN** it exits nonzero before constructing the app and identifies the invalid or missing field without exposing any values
- **AND** wildcard origins, lists, credentials, non-origin URL components and production HTTP are rejected

#### Scenario: Enable authentication separately from storage

- **GIVEN** a 64-hex-digit signing secret and one HTTPS origin or a local development or test HTTP loopback origin
- **WHEN** the API starts without database credentials
- **THEN** valid authentication requests receive 503 AUTH_UNAVAILABLE, health returns 200 and readiness returns 503
- **AND** no secret reaches the browser environment or the public port and mode result
