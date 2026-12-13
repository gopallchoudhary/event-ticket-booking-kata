# Design

## Context

`apps/web` now implements `WEB-01`–`WEB-08` and `WEVT-01`–`WEVT-06` (`TopNav`, `SiteFooter`, `@theme` tokens from [DESIGN.md](../../../apps/web/DESIGN.md), UI primitives `Button`/`Badge`/`Card`/`InputField`, `EventsApi`, URL-synced `CatalogFilters`, `EventsPage`, `EventDetailPage` with an authenticated booking placeholder, `DashboardPage`, and `AdminPage`). The backend already provides `POST /api/events/:id/book` (`BOOK-01`–`BOOK-07`), `GET /api/bookings/me` and `POST /api/bookings/:id/cancel` (`MGMT-01`–`MGMT-07`), and `POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, `DELETE /api/events/:id` (`EVT-03`–`EVT-08`) validated by `@repo/contracts`. See [proposal](proposal.md).

## Goals / Non-Goals

**Goals:**
- Connect `/events/:id` to real ticket booking (`POST /api/events/:id/book`) with strict CSRF and per-intention `Idempotency-Key` safety.
- Add My Bookings history and confirmation-gated whole-booking cancellation (`GET /api/bookings/me`, `POST /api/bookings/:id/cancel`) inside `/dashboard` (and `/bookings` route alias) using `DESIGN.md` cards, typography, and semantic alerts.
- Build the complete `/admin` event console (`POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, `DELETE /api/events/:id`) enforcing `@repo/contracts` validation, metadata-vs-inventory separation, and restricted soft deletion handling.
- Execute Change 11's full frontend verification run cleanly per `AGENTS.md` without redundant backend or Playwright runs ahead of Change 12.

**Non-Goals:**
- Changing backend APIs, database schemas, Prisma migrations, or shared `@repo/contracts`.
- Numbered seating, payment integrations, client-side inventory locking, or temporary ticket holds.
- Running backend test suites or authoring new Playwright E2E specs (`verify-and-prepare-assessment`, Change 12).

## Decisions

### 1. Shared query keys and API error extraction without circular module imports (`lib/`, `modules/`)

- **Centralized cache keys (`apps/web/src/lib/query-keys.ts`):** Define `authKeys`, `eventKeys`, and `bookingKeys` (`all: ["bookings"]`, `me: ["bookings", "me"]`) in a shared leaf module so `bookings.queries.ts` can invalidate `eventKeys` on book/cancel AND `events.queries.ts` can invalidate `bookingKeys.me` on metadata edit or soft delete with zero circular imports between `modules/bookings/` and `modules/events/`. Keep `eventKeys` and `authKeys` re-exported from `events.queries.ts` and `auth.queries.ts` (or point straight to `query-keys.ts`) so existing tests stay compatible.
- **Unified safe API error parser (`apps/web/src/lib/api-error.ts`):** Consolidate `{ error: { code, message } }` Zod parsing, status extraction, `isApiErrorCode(error, code)`, and safe message lookup in one pure helper reused across `events.api.ts`, `bookings.api.ts`, and optionally `auth.queries.ts`, preventing duplicated Axios error decoding.

### 2. Typed Bookings API, Idempotency-Key management, and Checkout UI (`modules/bookings/`, `EventDetailPage.tsx`)

- **`bookings.api.ts` & `bookings.queries.ts`:**
  - `createBookingsApi(client)`:
    - `book({ eventId, tickets, idempotencyKey })`: validates `eventIdParam`, `bookingBody`, and `bookingKey`, sends `POST /events/${id}/book` with `{ tickets }` and header `Idempotency-Key: idempotencyKey` (plus `X-CSRF-Protection: 1` from `apiClient` request interceptor), and validates response with `bookingDto`.
    - `listMine()`: calls `GET /bookings/me` and parses via `bookingHistory.parse(res.data).bookings`.
    - `cancel(bookingId)`: validates UUID via `eventIdParam`, sends `POST /bookings/${id}/cancel` with `{}` (matching `cancellationBody` & `MGMT-04`), and parses response via `bookingDto`.
  - Hooks: `useMyBookingsQuery(api)`, `useBookTicketsMutation(api)` (invalidates `bookingKeys.me`, `eventKeys.all`, and `eventKeys.detail(variables.eventId)`), and `useCancelBookingMutation(api)` (invalidates `bookingKeys.me` and `eventKeys.all`).
- **`BookingCheckoutPanel.tsx` on `/events/:id`:**
  - Keeps `tickets` input (string/numeric positive integer validated via `bookingBody`) and a component-owned `idempotencyKey` generated via `crypto.randomUUID()` (with clean fallback if needed).
  - **Key rotation vs retry rule (`BOOK-05`):** Editing `tickets` generates a fresh `idempotencyKey` immediately so changed requests never trigger accidental `409 IDEMPOTENCY_CONFLICT`; retrying after `503 EVENTS_UNAVAILABLE` or network error WITHOUT changing `tickets` preserves the exact key so replays return safely without double deduction. After `201`/`200` confirmation, renders a `Booking confirmation` card showing booking ID, tickets, frozen `$ticketUnitPrice`, `$totalPrice`, `bookedAt`, and link to `/dashboard`, and rotates `idempotencyKey` for any follow-up reservation.
  - Note `EventDetailPageProps`: accept optional `bookingsApi?: BookingsApi` (defaulting cleanly inside `AppView` via `createSessionRuntime` alongside `eventsApi` and `api`, and defaulting inside `EventDetailPage` only via `createBookingsApi(createApiClient())` if omitted—or passed explicitly in `EventDetailPage` tests cleanly so existing Change 10 `event-detail.test.tsx` keeps passing!).

### 3. Customer Booking History & Cancellation (`DashboardPage.tsx`, `MyBookingsSection.tsx`, `App.tsx`)

- Mount `MyBookingsSection` inside `DashboardPage` below the existing session card, preserving every existing element tested in `auth-routes.test.tsx` and `auth-session.spec.ts` (`Welcome, {user.name}`, `user.email`, `Sign out`, `Refresh session`, `Admin area`).
- Also wire `/bookings` under `ProtectedRoute` in `App.tsx` rendering `<DashboardPage ... />` (plus optional `My Bookings` link in `TopNav` if helpful or linking clearly to `/dashboard`!).
- **Inline two-step confirmation:** Clicking `"Cancel booking"` on an item with `booking.canCancel === true` reveals `"Confirm cancellation"` and `"Keep booking"` buttons directly inside that card (avoiding native `window.confirm()`, enabling reliable accessibility and React Testing Library interaction). While cancellation is in flight, disable confirm buttons cleanly (`cancellingId`).
- **Failure non-masking (`MGMT-07`):** When `useMyBookingsQuery` errors (`503`, `401`, network), render an accessible `role="alert"` panel with `Retry` instead of rendering the empty-bookings message. When `POST /api/bookings/:id/cancel` returns `409` (`EVENT_ALREADY_STARTED` or `BOOKING_ALREADY_CANCELLED`) or `404`, surface the safe message cleanly in `role="alert"` and trigger query invalidation/refetch so UI reflects authoritative server state.

### 4. Administrator Event Console (`modules/events/`, `AdminEventsWorkspace.tsx`, `AdminPage.tsx`)

- Extend `createEventsApi` cleanly in `events.api.ts` with administrator operations (`create`, `update`, `addSeats`, `softDelete`) alongside `list` and `getById` (all existing frontend tests already instantiate `createEventsApi` rather than hand-crafted mocks, keeping the typed boundary unified over `apiClient`).
- Extend `events.queries.ts`: `useCreateEventMutation`, `useUpdateEventMutation`, `useAddSeatsMutation`, `useDeleteEventMutation`, invalidating `eventKeys.all`, `eventKeys.detail(id)` (where applicable), and `bookingKeys.me` (for `PATCH` and `DELETE` since booking history displays updated venue/schedule or `canCancel` status!).
- **`AdminPage` & `AdminEventsWorkspace`:**
  - Preserve `Admin workspace`, `Signed in as administrator {user?.email}.`, and `Back to dashboard` at the top of `AdminPage` (`WEB-06` + Playwright compatibility).
  - Use `useEventsQuery(eventsApi, { includePast: true })` so admins inspect upcoming, sold-out, and past events in one roster.
  - **Create Event form:** Validates locally with `createEvent` (converting `datetime-local` input via `new Date(local).toISOString()` and enforcing strictly future date locally), formats decimal `ticketPrice` cleanly (`eventPrice`), disables duplicate submits, surfaces `409 EVENT_CODE_TAKEN`/`400` in `role="alert"`.
  - **Edit Metadata form:** Opens inline/panel for selected event; sends ONLY metadata fields (`eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice`) validated via `updateEvent`—no `totalSeats`/`seatsAvailable` inputs exist in the edit form (`EVT-05`).
  - **Add Seats control:** Validates positive integer `quantity` via `addSeats`, invokes `POST /api/events/:id/seats`, handles `409 EVENT_ALREADY_STARTED`/`404`.
  - **Restricted Soft Delete:** Inline confirmation (`Delete event` -> `Confirm delete` / `Cancel`), calling `DELETE /api/events/:id`; surfaces clear `409 EVENT_HAS_CONFIRMED_BOOKINGS` alert if confirmed bookings block deletion.

### 5. `DESIGN.md` Visual Parity & Reusable UI Architecture across Dialogs, History, and Admin Forms

- **Shared primitives & cohesive inputs:** Reuse [Button.tsx](../../../apps/web/src/components/ui/Button.tsx), [Badge.tsx](../../../apps/web/src/components/ui/Badge.tsx), [Card.tsx](../../../apps/web/src/components/ui/Card.tsx), [InputField.tsx](../../../apps/web/src/components/ui/InputField.tsx), and [styles.ts](../../../apps/web/src/components/ui/styles.ts) across `BookingCheckoutPanel`, `MyBookingsSection`, and `AdminEventsWorkspace`. Extract any new shared control primitives cleanly under `apps/web/src/components/ui/` (e.g., `SelectField.tsx` styling `<select>` identically via `inputBaseClasses` `40px`/`8px` `#e5e7eb -> #111111` focus, and `ConfirmActionPanel.tsx` / accessible confirmation dialog supporting `Escape` dismissal, hairline `#ffffff` cancel vs `#111111` confirm `>= 40px` buttons, `12px`–`16px` max radius, `#ffffff` surface, and `0 4px 12px rgba(0,0,0,0.08)` elevated shadow) instead of duplicating bespoke Tailwind strings across booking and admin forms.
- **Typography, color & surface discipline:** Keep all section/dialog headings at `Inter` weight `600` with negative tracking (`text-display-sm`, `text-title-lg`, `text-title-md`, `text-title-sm`, never `font-bold` `700`), all technical metadata (`eventCode`, booking IDs, `$ticketUnitPrice`, `$totalPrice`, timestamps, seat ratios) in `JetBrains Mono` (`text-code`), `#ffffff` canvas alternating cleanly with `#f5f5f5` `12px`-radius cards (`24px`–`32px` padding, `24px` gutters) and nested `#ffffff` interactive sub-cards, monochrome `#111111` primary CTAs (`#242424` active, `#e5e7eb` disabled, zero invented hover colors), `#f8f9fa` `nav-pill-group` filters where grouped views switch cleanly, zero dark cards above the `#101010` closing `SiteFooter`, and single-column responsive collapse below `768px`.

### 6. Frontend TDD & Change 11 Verification Boundaries (`AGENTS.md`)

- Write tests strictly outside `src/` under `apps/web/tests/component/` using MSW (`setupMswServer` from `tests/helpers/msw.ts`) + React Testing Library + isolated `QueryClient`.
- Follow strict Red-Green-Refactor (`RED` failing commit -> `GREEN` passing commit) targeting only the relevant component test file(s) during individual increments.
- At Change 11 completion (`Task 5.1`), run the full frontend completion gate (`pnpm test:component`, `pnpm exec vitest run --project unit apps/web/tests/unit/env.test.ts`, `pnpm --filter web lint`, `pnpm --filter web check-types`, `pnpm --filter web build`, source/bundle hygiene scans, Prettier check, and `openspec validate --strict`), leaving backend runs, Playwright E2E, and V8 coverage to Change 12.

## Risks / Trade-offs

- **Stale browser capacity or start timestamps while user decides** -> Treat server `409 INSUFFICIENT_SEATS`, `409 EVENT_ALREADY_STARTED`, and `canCancel` rejections as authoritative (`BOOK-04`, `MGMT-03`), revalidating queries after conflict so stale counts update immediately.
- **Accidental `409 IDEMPOTENCY_CONFLICT` across modified checkout attempts** -> Rotate the client `Idempotency-Key` whenever `tickets` or `eventId` changes, while preserving the exact key across identical transient-error retries (`BOOK-05`).
- **Circular imports between `modules/events` and `modules/bookings` cache invalidation** -> Keep query keys in shared `src/lib/query-keys.ts` (`authKeys`, `eventKeys`, `bookingKeys`) and shared error parsing in `src/lib/api-error.ts`.
- **Breaking existing auth/E2E tests in `DashboardPage` / `AdminPage`** -> Preserve every existing accessible heading, email display, `Sign out`, `Refresh session`, `Admin workspace`, `Admin area`, and `Back to dashboard` element and re-run `auth-routes.test.tsx`, `app-shell-design.test.tsx`, and `auth-forms.test.tsx` during Tasks 3.x–4.x.
