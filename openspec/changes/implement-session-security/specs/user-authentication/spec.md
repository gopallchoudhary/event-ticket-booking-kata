# Spec Delta

## MODIFIED Requirements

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
