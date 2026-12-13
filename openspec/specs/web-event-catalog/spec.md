# web-event-catalog Specification

## Purpose

Provide public hero event discovery, multi-criteria catalog search and filtering, category-driven card presentation, and active event detail views in the React SPA backed by the public events API.

## Requirements

### Requirement: WEVT-01 Public hero and catalog browsing

The `/` and `/events` routes SHALL render the Event Tickets hero band (`7/5` responsive layout collapsing below `768px`) and active catalog fetched from `GET /api/events` (`{ events: EventDto[] }`) without authentication, laid out across alternating surface bands and responsive `3/2/1`-column grids with sold-out states indicated.

#### Scenario: Browse public catalog without signing in

- **GIVEN** an unauthenticated visitor opening `/` or `/events` and active upcoming events including one sold-out event
- **WHEN** the catalog query succeeds
- **THEN** the `#ffffff` hero band (`display-xl` `64px -> 32px` headline and `hero-app-mockup-card` capped at `16px` radius / `24px` padding), live event count summary, and `#f5f5f5` active event cards across `24px` grid gutters (title, venue, category pill, monospace code, schedule, canonical two-decimal `ticketPrice`, and `seatsAvailable / totalSeats` badge—with optional `#f59e0b` low-seat cue—or `Sold out` state) render without calling authenticated endpoints before closing into the `#101010` footer

#### Scenario: Preserve responsive column density

- **GIVEN** an active event catalog viewed at desktop (`>= 1024px`), tablet (`768px–1023px`), and mobile (`< 768px`) widths
- **WHEN** the catalog grid lays out event cards
- **THEN** the layout scales cleanly from 3 columns on desktop to 2 on tablet and 1 on mobile without overflowing the viewport

### Requirement: WEVT-02 Multi-criteria search and URL filter sync

The catalog view SHALL support filtering by grouped `nav-pill-group` category tabs (`All` plus each backend category), `q`, literal `name` and `venue` text, `minPrice`/`maxPrice`, timezone-aware `from`/`to` dates, and `includePast`, keeping active filters synchronized with URL search parameters so links and browser reloads preserve results.

#### Scenario: Combine category tabs, search, price, and date filters with URL persistence

- **GIVEN** a visitor on `/` or `/events`
- **WHEN** they select a category tab (`CONFERENCE`), enter search terms (`q`, `name`, `venue`), set `minPrice`/`maxPrice`, toggle `includePast`, and submit or apply filters
- **THEN** matching query parameters serialize into the browser URL and `GET /api/events` receives normalized filters matching `@repo/contracts`, and reloading that URL restores the same filter controls and query

### Requirement: WEVT-03 Contract-validated filter inputs

Client catalog filter controls MUST validate against shared query rules (`eventListQuery`) before dispatching filtered queries, rejecting malformed prices, reversed price or date ranges, and oversized text locally with accessible alerts while permitting valid zero, single-bound, and equal-bound ranges.

#### Scenario: Reject reversed ranges or invalid prices without corrupting active results

- **GIVEN** a visitor entering `minPrice=25` and `maxPrice=10`, excess precision `10.125`, or reversed `from`/`to` dates
- **WHEN** validation runs
- **THEN** an accessible validation error message is displayed without issuing a malformed API request
- **AND** single-bound queries (`maxPrice=0`), equal bounds (`minPrice=20`, `maxPrice=20`), and blank `q` submit cleanly

### Requirement: WEVT-04 Catalog loading, empty, and error states

While events load, the catalog SHALL display accessible loading placeholders; when zero events match active filters, it SHALL display an empty state with a single-action filter reset; and when the backend returns `503` or network errors, it SHALL render a recoverable error alert with a retry control without erasing entered filters.

#### Scenario: Transition cleanly through loading, empty, and retryable failure states

- **GIVEN** a catalog request initially pending, followed by an empty array response or a `503 EVENTS_UNAVAILABLE` failure
- **WHEN** each response state resolves
- **THEN** loading displays an accessible `status` indicator, an empty result offers `Reset filters` clearing URL/input filters back to defaults, and an API error shows an accessible error `alert` plus a `Retry` action that re-queries `GET /api/events`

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

### Requirement: WEVT-06 Category visuals and accessible touch targets

Event cards and detail banners SHALL pair monochrome CTAs (`#111111`), `#f5f5f5` cards (`12px` radius), and `badge-pill` category accents using static category vectors rather than uploaded images, while maintaining accessible focus indicators, `>= 40px` button/input targets, and `DESIGN.md` circular badge geometry.

#### Scenario: Enforce category differentiation without uploaded imagery or color-broken CTAs

- **GIVEN** events spanning `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, and `OTHER`
- **WHEN** cards and category badges render
- **THEN** each category displays a distinct static icon and badge token (`#fb923c`, `#ec4899`, `#8b5cf6`, `#34d399`, neutral) inside `24px`–`32px` padded cards with zero `<img>` user-upload URLs, primary actions stay `#111111` on light surfaces, buttons and inputs meet `>= 40px` height (`>= 40px` interactive tap target on pill tabs and circular icon utilities), and `36px` visual `avatar-circle` / `button-icon-circular` geometry aligns with `DESIGN.md`
