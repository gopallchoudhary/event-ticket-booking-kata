# web-bookings Specification

## Purpose

Provide authenticated customers with an accessible booking history view, booking-time price snapshots, resilient history error recovery, and two-step whole-booking cancellation on the web client.

## Requirements

### Requirement: WBOOK-01 Customer booking history and price snapshots

Authenticated callers on `/dashboard` (and `/bookings`) SHALL fetch their own bookings via `GET /api/bookings/me`, display records in exact API order with frozen `ticketUnitPrice` and `totalPrice`, live event summaries (even after event soft deletion), status badges, and empty states without treating errors as empty.

#### Scenario: Render customer bookings, snapshots, and soft-deleted event summaries

- **GIVEN** a signed-in user (`USER` or `ADMIN`) with confirmed and cancelled bookings including one whose event was later soft-deleted or updated
- **WHEN** `/dashboard` or `/bookings` loads `GET /api/bookings/me`
- **THEN** existing dashboard session controls remain intact alongside `My Bookings` inside `DESIGN.md` `#f5f5f5` (`12px` radius, `24px`–`32px` padding) cards on `#ffffff` canvas before the `#101010` footer, using weight-600 negative-tracked Inter titles, `JetBrains Mono` codes/frozen `$ticketUnitPrice`/`$totalPrice`/timestamps, distinct `CONFIRMED` (`#10b981`) vs neutral `CANCELLED` `badge-pill` indicators, live event summaries, and advisory cancellation controls only where `canCancel` is true

#### Scenario: Distinguish empty history from failed history loads

- **GIVEN** a signed-in user whose `GET /api/bookings/me` returns `{"bookings":[]}` vs one failing with `503 EVENTS_UNAVAILABLE` or `401 UNAUTHENTICATED`
- **WHEN** each response settles
- **THEN** an empty array renders a `#f5f5f5` (`12px` radius) empty-bookings state with a monochrome `#111111` link to `/events`, while failures never pretend to be empty and instead show an accessible `#ef4444` semantic `role="alert"` banner with a `#111111` `Retry` control

### Requirement: WBOOK-02 Accessible whole-booking cancellation

Eligible confirmed bookings SHALL provide an inline two-step cancellation flow (`Cancel booking` followed by confirmation) sending `POST /api/bookings/:id/cancel` with an empty JSON body and `X-CSRF-Protection: 1`, preventing concurrent duplicate submissions, updating status to `CANCELLED`, and refreshing both booking history and event availability caches.

#### Scenario: Confirm and complete whole-booking cancellation

- **GIVEN** an authenticated owner viewing a booking with `canCancel: true`
- **WHEN** they select `Cancel booking`, dismiss with `Escape` / `Keep booking`, or confirm cancellation and `POST /api/bookings/:id/cancel` succeeds
- **THEN** the confirmation panel/dialog renders on an elevated `#ffffff` surface (`12px`–`16px` max radius, `#e5e7eb` hairline, `0 4px 12px` shadow) without blocking `window.confirm`, exposes `>= 40px` monochrome buttons (`#111111` `Confirm cancellation` vs hairline `#ffffff` `Keep booking`), supports `Escape` dismissal, disables duplicate clicks while pending, and `200` transitions the card to `CANCELLED` with `cancelledAt` while invalidating booking history and event catalog/detail queries

### Requirement: WBOOK-03 Authoritative cancellation conflict recovery

When cancellation is rejected by the backend (`409 EVENT_ALREADY_STARTED`, `409 BOOKING_ALREADY_CANCELLED`, `404 BOOKING_NOT_FOUND`, `401`, `403`, or `503`), the UI MUST surface an accessible error banner without assuming seat restoration and refresh history on conflict so state stays accurate.

#### Scenario: Surface start cutoff or already-cancelled rejections

- **GIVEN** a booking whose UI showed `Cancel booking` before the event started or before another tab cancelled it
- **WHEN** `POST /api/bookings/:id/cancel` returns `409 EVENT_ALREADY_STARTED` or `409 BOOKING_ALREADY_CANCELLED`
- **THEN** an accessible `role="alert"` explains why the cancellation could not proceed and booking history revalidates to reflect authoritative server state
