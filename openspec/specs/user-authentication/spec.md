# user-authentication Specification

## Purpose

Let attendees and administrators establish their identity, use protected operations and end one device session without disrupting another.

## Requirements

### Requirement: AUTH-01 Public registration

POST /api/auth/register SHALL accept only name, email and password. It MUST store a salted adaptive password hash, assign USER and return 201 with only the public user. Registration MUST leave sessions and cookies unchanged.

#### Scenario: Register without signing in

- **GIVEN** an unused valid email
- **WHEN** a caller submits valid data with surrounding spaces on the name and email
- **THEN** one USER is stored with trimmed name and trimmed lowercase email and the password verifies against its hash
- **AND** the response contains exactly id, name, email and role, creates no session and sends no Set-Cookie

#### Scenario: Reject privilege fields

- **GIVEN** otherwise valid registration data
- **WHEN** the body includes role, id or another unknown field
- **THEN** 400 VALIDATION_ERROR is returned with no account, session or cookie changes

### Requirement: AUTH-02 Credential validation

New accounts MUST have a trimmed name of 1–100 Unicode code points, a valid trimmed email of at most 254 characters and an unmodified password of at least 8 Unicode code points and at most 72 UTF-8 bytes. Login SHALL accept only email and password as strings with a valid email and a nonempty password within the byte limit.

#### Scenario: Accept exact boundaries

- **GIVEN** otherwise valid account data
- **WHEN** the password has exactly 8 code points or exactly 72 bytes within both limits
- **THEN** registration succeeds and leading and trailing password whitespace remains significant

#### Scenario: Reject invalid input

- **GIVEN** a registration or login request
- **WHEN** a required field is absent, wrongly typed or invalid, including a 73-byte password, or a new password has 7 code points
- **THEN** the API returns 400 VALIDATION_ERROR without writing data or issuing cookies

### Requirement: AUTH-03 Unique account identity

Registration SHALL reject duplicate emails ignoring case and surrounding spaces, including concurrent attempts.

#### Scenario: Existing account

- **GIVEN** a registered address
- **WHEN** a caller registers a case and space variant
- **THEN** 409 EMAIL_TAKEN leaves the original credentials, role and sessions unchanged

#### Scenario: Concurrent registration

- **GIVEN** two valid variants of one unused address
- **WHEN** both attempts contend for the same identity
- **THEN** one returns 201 and the other 409 EMAIL_TAKEN with exactly one persisted user and no session

### Requirement: AUTH-04 Login

POST /api/auth/login SHALL verify the password for the normalized email and start a distinct session for each successful login. The session MUST expire exactly seven days from login. Only a unique hash of the opaque refresh token may persist.

#### Scenario: Independent device logins

- **GIVEN** a registered USER or seeded ADMIN
- **WHEN** two clients log in with correct credentials using different case and spacing on the email
- **THEN** each receives 200 with the public user and its own access and refresh cookies
- **AND** two linked unrevoked sessions have distinct refresh hashes and neither raw token is stored

#### Scenario: Indistinguishable failures

- **GIVEN** a syntactically valid login
- **WHEN** the email is unknown or the supplied password is wrong
- **THEN** both return the same 401 INVALID_CREDENTIALS body and leave sessions and cookies unchanged

### Requirement: AUTH-05 Browser credentials

Login and refresh SHALL issue host-only HttpOnly cookies named access_token at /api and refresh_token at /api/auth. Both MUST use SameSite=Lax and Secure under HTTPS, allowing HTTP only on local development and test loopback hosts. Access JWTs MUST be valid for at most 15 minutes. Neither credential may outlive the session.

#### Scenario: Cookie scope

- **GIVEN** a successful production login
- **WHEN** the browser receives both cookies
- **THEN** both are Secure with the specified flags and paths, no Domain, and lifetimes of 900 and 604800 seconds respectively

#### Scenario: Near absolute expiry

- **GIVEN** an active session with 60 seconds remaining
- **WHEN** refresh succeeds
- **THEN** both cookie lifetimes and the access expiry are capped by the original deadline

### Requirement: AUTH-06 Protected identity

GET /api/auth/me and protected operations SHALL require a verified unexpired access cookie bound to the same active session and user. Authorization MUST use the current stored role. Session and JWT deadlines are exclusive.

#### Scenario: Current profile

- **GIVEN** a valid access JWT for a live session
- **WHEN** the owner requests /me with another user's id or role in the query
- **THEN** 200 returns only the current public profile of the authenticated subject, with no cookie changes

#### Scenario: Reject untrusted identity

- **GIVEN** a missing, forged, expired or incorrectly scoped JWT, a session belonging to another subject, or a missing, revoked or expired session
- **WHEN** a protected request is checked, including exactly at either expiry
- **THEN** 401 UNAUTHENTICATED prevents dispatch and data changes, even with a refresh cookie or bearer header

### Requirement: AUTH-07 Role checks

Admin-only operations MUST authorize only a currently authenticated ADMIN. Both roles SHALL be eligible for ordinary authenticated operations.

#### Scenario: Enforce the stored role

- **GIVEN** a protected operation restricted to ADMIN
- **WHEN** an anonymous caller, a USER claiming ADMIN and an ADMIN request it separately
- **THEN** the first two receive 401 UNAUTHENTICATED and 403 FORBIDDEN respectively and only the administrator reaches the handler

#### Scenario: Role change

- **GIVEN** a signed-in administrator whose stored role changes to USER
- **WHEN** the same unexpired token is presented again
- **THEN** admin access is denied with 403 FORBIDDEN while /me returns the USER profile

### Requirement: AUTH-08 Single-use refresh

POST /api/auth/refresh SHALL replace the presented current refresh credential, append the retired digest to that session's retired token history and issue a fresh pair for the same active session atomically. Replaying any already-rotated digest for that session MUST commit revocation of that session without revoking unrelated devices and return 401 INVALID_REFRESH. Success returns 200 with the public user. The session deadline MUST remain fixed. Failure MUST NOT overwrite the browser's cookies.

#### Scenario: Rotate after access expiry

- **GIVEN** a current refresh cookie with expired or absent access
- **WHEN** the client refreshes before session expiry
- **THEN** the old hash moves to the session's retired history and the new access JWT authenticates the same user and session
- **AND** replaying the retired token revokes that session, renders the winning pair unusable and returns 401 INVALID_REFRESH

#### Scenario: Reject invalid or late refresh

- **GIVEN** a missing, malformed, unknown or revoked token, or a session reaching expiry while waiting for a lock
- **WHEN** refresh eligibility is evaluated after any wait
- **THEN** 401 INVALID_REFRESH leaves all rows unchanged and sends no Set-Cookie

#### Scenario: Concurrent refresh

- **GIVEN** two uncoordinated clients presenting the same current refresh token
- **WHEN** their refresh requests contend for the same session
- **THEN** the first succeeds with 200 and issues replacement cookies, while the second detects the now-retired token and returns 401 INVALID_REFRESH
- **AND** the session is revoked so neither the replacement pair nor the replayed token remains usable while other device sessions remain active

### Requirement: AUTH-09 Device logout

POST /api/auth/logout SHALL revoke the authenticated session and expire both cookies at their original paths. A valid access cookie identifies the session first. With absent or expired access the current refresh credential suffices. Checks after revocation commits MUST reject all credentials of that session immediately.

#### Scenario: One device signs out

- **GIVEN** two active sessions for a user
- **WHEN** one logs out
- **THEN** 204 with an empty body expires both cookies, revokes just that row and leaves the other session usable
- **AND** the original access and refresh credentials now fail with 401

#### Scenario: Expired access

- **GIVEN** an expired access cookie with a current refresh token
- **WHEN** logout is requested
- **THEN** 204 revokes the matching session and clears both cookies

#### Scenario: Unauthenticated logout

- **GIVEN** no usable session proof
- **WHEN** logout is requested again
- **THEN** 401 UNAUTHENTICATED changes no rows or cookies

#### Scenario: Logout races with rotation

- **GIVEN** a valid access JWT and current refresh token from the same session
- **WHEN** logout by access and refresh overlap
- **THEN** logout succeeds and the session ends revoked regardless of order
- **AND** a refresh ordered after revocation fails and any pair issued before revocation is unusable afterwards

### Requirement: AUTH-10 Browser request protection

The API SHALL permit credentialed cross-origin authentication only for the configured exact origin. Every authentication POST MUST require that Origin and X-CSRF-Protection set to 1. Register and login MUST use application/json.

#### Scenario: Allowed browser

- **GIVEN** the configured web origin
- **WHEN** it preflights a login with Content-Type and X-CSRF-Protection
- **THEN** 204 permits the exact origin, credentials, POST and the requested headers without authentication or mutation

#### Scenario: Reject cross-site writes

- **GIVEN** an otherwise valid auth POST including login or logout
- **WHEN** Origin is missing, null or different, or the required custom header is absent or incorrect
- **THEN** 403 CSRF_REJECTED leaves data and cookies unchanged
- **AND** untrusted origins receive no credentialed access on preflight or actual requests

#### Scenario: Unsupported content

- **GIVEN** both protections pass
- **WHEN** a client posts form data to register or login
- **THEN** 415 UNSUPPORTED_MEDIA_TYPE leaves state unchanged

### Requirement: AUTH-11 Private responses and failures

Auth responses SHALL use Cache-Control no-store. Errors MUST contain only an error object with a stable code and safe message. Tokens may appear only in the intended Set-Cookie fields. Logs and response bodies MUST exclude passwords, hashes, token values, keys, driver details and stacks.

#### Scenario: Storage unavailable

- **GIVEN** a valid request requiring an unavailable database
- **WHEN** the API cannot complete authentication
- **THEN** 503 AUTH_UNAVAILABLE issues no credentials or false success and health remains available

#### Scenario: Failed transaction

- **GIVEN** an injected failure after a session write before commit
- **WHEN** login or rotation aborts
- **THEN** the transaction rolls back, no cookies are issued and unexpected errors use 500 INTERNAL_ERROR
- **AND** any previous refresh credential remains current and diagnostic markers stay private

### Requirement: AUTH-12 Administrative provisioning

An explicit administrative seed command SHALL create an ADMIN from operator-supplied inputs using the new-account rules. It MUST verify its target, refuse missing or invalid input and never upgrade or overwrite an existing account.

#### Scenario: Provision once

- **GIVEN** a verified development target and valid unique credentials
- **WHEN** the operator runs the seed command
- **THEN** one ADMIN is created with a password hash, can log in and has no session before login
- **AND** the command prints no credential or hash

#### Scenario: Refuse unsafe provisioning

- **GIVEN** missing credentials, an unsafe target, or an existing USER or ADMIN with the same normalized email
- **WHEN** the operator runs the command
- **THEN** the command exits nonzero without changing users or sessions or exposing sensitive values
