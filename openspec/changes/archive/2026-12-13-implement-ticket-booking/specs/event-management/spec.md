# Spec Delta

## MODIFIED Requirements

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
