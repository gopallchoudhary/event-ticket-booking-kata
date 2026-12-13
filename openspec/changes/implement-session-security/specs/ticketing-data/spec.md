# Spec Delta

## MODIFIED Requirements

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
