# Spec Delta

## MODIFIED Requirements

### Requirement: WEVT-05 Event detail retrieval and booking entry

`/events/:id` SHALL validate the route UUID before requesting `GET /api/events/:id`, display complete metadata, canonical price, capacity, and category accent, recover cleanly on missing (`404`) or malformed IDs, prompt anonymous visitors to sign in, and allow signed-in callers to reserve tickets via `POST /api/events/:id/book` with `Idempotency-Key` retry safety and server-authoritative conflict feedback.

#### Scenario: Display active event details and handle missing or malformed IDs

- **GIVEN** a valid active event UUID, a soft-deleted or nonexistent UUID causing `404`, and a non-UUID `/events/not-an-id` path
- **WHEN** a visitor navigates to each detail route
- **THEN** the active event shows full metadata, `seatsAvailable / totalSeats`, sold-out vs bookable status (`Sign in to reserve tickets` linking to `/login` with return path when anonymous), `404` renders a friendly unavailable-event recovery state with a back link to `/events`, and a non-UUID fails client validation locally without calling `/api/events/not-an-id`

#### Scenario: Reserve tickets with idempotent retry protection and cache sync

- **GIVEN** an authenticated `USER` or `ADMIN` viewing an open upcoming event on `/events/:id`
- **WHEN** they enter a positive integer ticket quantity and submit the reservation form, retry after a transient `503` failure, or edit the quantity before a new attempt
- **THEN** `POST /api/events/:id/book` renders inside a nested `#ffffff` (`12px` radius, `#e5e7eb` hairline) panel with a `40px` `#111111`-focused quantity input, monochrome `#111111` submit CTA (`40px`, `8px` radius, `#242424` active, `#e5e7eb` disabled), `X-CSRF-Protection: 1` and a generated `Idempotency-Key` header, duplicate submission blocked while pending, stable key reuse on unchanged retries vs key rotation on edits, a `DESIGN.md` confirmation view (`JetBrains Mono` `ticketUnitPrice`, `totalPrice`, `bookedAt`, and link to `/dashboard`, capped at `16px` radius), and clean invalidation of event detail, catalog list, and booking history caches

#### Scenario: Surface validation and server conflict rejections cleanly

- **GIVEN** invalid ticket input (`0`, fractional, or non-numeric) or backend rejections (`409 INSUFFICIENT_SEATS`, `409 EVENT_ALREADY_STARTED`, `409 IDEMPOTENCY_CONFLICT`, `404 EVENT_NOT_FOUND`, `401 UNAUTHENTICATED`, `503 EVENTS_UNAVAILABLE`)
- **WHEN** client validation runs or the booking request fails
- **THEN** an accessible `#ef4444`/`#f59e0b` semantic `role="alert"` explains the issue inside the `DESIGN.md` chrome (zero `indigo-*` or weight-`700` headings) without hiding retry/navigation controls or storing credentials in browser storage
