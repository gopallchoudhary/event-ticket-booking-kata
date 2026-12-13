# web-admin-events Specification

## Purpose

Enable authenticated administrators on `/admin` to list active and past events, create new events, edit non-inventory metadata, add seat capacity atomically, and perform confirmation-gated restricted soft deletion.

## Requirements

### Requirement: WADM-01 Admin event workspace and roster visibility

`/admin` SHALL remain restricted to `ADMIN` callers per `WEB-06` (preserving existing workspace headings and dashboard navigation), load active upcoming and past events via `GET /api/events?includePast=true`, display codes, schedules, prices, and `seatsAvailable / totalSeats`, and surface recoverable loading, empty, or error states.

#### Scenario: Render admin event roster with loading and error recovery

- **GIVEN** an authenticated `ADMIN` opening `/admin` while non-`ADMIN` callers still see `Access denied`
- **WHEN** `GET /api/events?includePast=true` completes, returns empty, or fails with `503 EVENTS_UNAVAILABLE`
- **THEN** existing `Admin workspace` and `Back to dashboard` elements stay present inside the `1200px` `#ffffff` canvas above `#101010` `SiteFooter` (with zero competing dark cards, zero `indigo-*`, and responsive stacking `< 768px`), active and past events render inside `#f5f5f5` `12px`-radius cards (`24px` gutters, optional `nav-pill-group` filters) with weight-600 negative-tracked Inter titles, category `badge-pill` accents, `JetBrains Mono` `eventCode`, canonical `ticketPrice`, and `seatsAvailable / totalSeats`, empty lists show a `#f5f5f5` empty notice, and errors render a `#ef4444` alert with a `#111111` `Retry` button

### Requirement: WADM-02 Contract-validated event creation

The admin create-event form SHALL validate inputs via `@repo/contracts` (`createEvent` rules including future `dateTime`, two-decimal `ticketPrice`, and positive integer `totalSeats`), send `POST /api/events` with `X-CSRF-Protection: 1`, prevent duplicate submissions, refresh event caches on `201`, and surface `409 EVENT_CODE_TAKEN` or `400 VALIDATION_ERROR`.

#### Scenario: Create an event and handle duplicate code conflicts

- **GIVEN** an authenticated `ADMIN` submitting event creation details
- **WHEN** client validation rejects a past date/bad price, `POST /api/events` returns `409 EVENT_CODE_TAKEN`, or succeeds with `201`
- **THEN** form inputs and selects follow `DESIGN.md` `40px` (`8px` radius, `#e5e7eb` -> `#111111` focus) chrome with a `#111111` primary CTA (`#242424` active, `#e5e7eb` disabled), invalid inputs fail locally with semantic `role="alert"` before hitting the API, duplicate event codes preserve form inputs cleanly inside an alert, and `201` clears the form, shows a `#10b981` `role="status"` confirmation, and invalidates event catalog/roster queries

### Requirement: WADM-03 Metadata updates without inventory mutation

The admin metadata edit form SHALL validate updates against `@repo/contracts` (`updateEvent`, requiring at least one field and future `dateTime` when set), send `PATCH /api/events/:id` excluding `totalSeats` and `seatsAvailable`, preserve inventory counts, surface conflicts/missing events, and invalidate event and booking history caches.

#### Scenario: Update event metadata cleanly without modifying seat inventory

- **GIVEN** an `ADMIN` selecting an event with existing `totalSeats` and `seatsAvailable`
- **WHEN** they submit edited metadata or attempt submitting unchanged fields
- **THEN** the edit panel/dialog uses `DESIGN.md` `#ffffff` (`12px` radius, `#e5e7eb` hairline) form chrome with `40px` controls, `#111111` save CTA, and hairline `Cancel` control, unchanged submissions fail local validation cleanly, valid metadata payloads omit `totalSeats` and `seatsAvailable` from `PATCH /api/events/:id`, and `200` updates the roster and invalidates event and `GET /api/bookings/me` caches while `409`/`404` preserve inputs with clear alerts

### Requirement: WADM-04 Atomic capacity additions and restricted soft deletion

The admin workspace SHALL provide a dedicated `Add seats` control (`addSeats` validation, `POST /api/events/:id/seats`) and an inline confirmation-gated `Delete event` control (`DELETE /api/events/:id`), refreshing event/booking caches on success and surfacing `409 EVENT_ALREADY_STARTED`, `409 EVENT_HAS_CONFIRMED_BOOKINGS`, or `404` rejections clearly.

#### Scenario: Add seats atomically and enforce confirmation on restricted deletion

- **GIVEN** an active event in `/admin` with confirmed bookings on one event and no confirmed bookings on another
- **WHEN** an `ADMIN` adds positive integer seats via `POST /api/events/:id/seats`, or triggers `Delete event` (dismissible via `Escape` / `Cancel` or confirmed via `DELETE /api/events/:id`)
- **THEN** `Add seats` uses `40px` `text-input` + `#111111` button styling and rejects invalid seat counts locally while updating capacity on `200` (`409 EVENT_ALREADY_STARTED` surfaces an alert), deleting the unbooked event confirms on a `DESIGN.md` (`<= 16px` radius) `#ffffff` confirmation panel/dialog (`>= 40px` actions) and removes the row on `204`, and deleting the booked event displays `409 EVENT_HAS_CONFIRMED_BOOKINGS` in `role="alert"` without removing the row
