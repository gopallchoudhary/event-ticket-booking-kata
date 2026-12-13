# Proposal

## Why

The backend now provides full authentication, public active-event browsing/search, ticket booking, and booking management APIs, while `apps/web` currently renders only bare starter authentication screens without event discovery views or a cohesive visual system. Implementing `build-web-authentication-and-events` delivers the public Event Tickets storefront, search and filtering catalog, event detail views, and the unified design-system shell built from [apps/web/DESIGN.md](../../../apps/web/DESIGN.md) ahead of web booking checkout and admin management (`Change 11`).

## What Changes

- **Design System Foundation (`apps/web/DESIGN.md`):** Configure semantic CSS theme tokens (`canvas`, `surface-soft`, `surface-card`, `surface-strong`, `surface-dark`, `surface-dark-elevated`, `primary`, `primary-active`, `primary-disabled`, `on-primary`, `on-dark`, `on-dark-soft`, `ink`, `body`, `muted`, `muted-soft`, `hairline`, `hairline-soft`, `brand-accent`, `badge-*`, `success`, `warning`, `error`), `#111111` input-focus emphasis, 4px spacing scale, border-radius scale (`4px`/`6px`/`8px`/`12px`/`16px`/pill/circle), bundled offline `@fontsource/inter` (display weight 600 with negative display tracking `-0.5px` to `-2px`, UI weight 400–600) and `@fontsource/jetbrains-mono`, and Event Tickets branding without Cal.com copy or branding.
- **Unified Responsive Shell & Auth UI Refresh (`web-session`):** Extract `TopNav` (replacing inline `AppHeader`, linking the brand mark to `/`, and rendering a `36px` user-initials `avatar-circle` when signed in), add a conditionally mounted mobile navigation sheet (`< 768px`), apply monochrome `#111111` primary CTAs, hairline secondary actions, `nav-pill-group`, `#f5f5f5` cards (`12px` radius), semantic feedback states, and the `#101010` closing footer across auth forms, dashboard, and admin boundary screens while preserving every `WEB-01`–`WEB-06` functional, CSRF, Web Lock, and security behavior.
- **Public Event Discovery & Detail Catalog (`web-event-catalog`):**
  - Mount the public Hero + Event Catalog landing view at `/` (and `/events`) and single-event detail page at `/events/:id`, keeping `/dashboard` and `/admin` protected via `ProtectedRoute`.
  - Add typed Axios client (`apps/web/src/modules/events/events.api.ts`) and TanStack Query hooks (`events.queries.ts`) querying `GET /api/events` and `GET /api/events/:id` and validating filters and responses with `@repo/contracts` (`eventListQuery`, `eventListResponse`, `eventDto`, `eventIdParam`).
  - Build accessible filter/search controls (`q`, literal `name`, literal `venue`, `category` pill-group tabs, `minPrice`/`maxPrice`, timezone-aware `from`/`to` dates, `includePast`), URL query-param synchronization, category vector visuals/badge accents, sold-out/loading/empty/error states, and sign-in/booking entry points on `/events/:id`.
- **Frontend HTTP Testing Setup:** Add `msw` (`devDependency`) cleanly in `apps/web` for realistic HTTP boundary component/integration testing alongside strict Vitest + React Testing Library TDD and scoped Change 10 verification (`AGENTS.md` Test Execution and Resource Optimization).

## Capabilities

### New Capabilities
- `web-event-catalog`: Public event hero landing band, active catalog listing, multi-criteria filtering/search with URL sync, event detail pages, category visuals, and resilient loading, empty, sold-out, and error states.

### Modified Capabilities
- `web-session`: Extend the existing web session capability with the responsive application shell (`<768px`/`768–1024px`/`1024–1440px`/`>1440px`), `DESIGN.md` typography/palette/component system adapted to Event Tickets, and public landing routing (`/`, `/events`, `/events/:id`) preserving all `WEB-01`–`WEB-06` auth and session contracts.

## Impact

- **Affected workspaces:** `apps/web`, `pnpm-lock.yaml` (`@fontsource/inter`, `@fontsource/jetbrains-mono`, `msw` in `apps/web/package.json`), `README.md` / `docs/`.
- **Unchanged boundaries:** `apps/api`, `packages/contracts`, `packages/services`, `packages/repositories`, `packages/db`, and existing cookie/JWT/Web Lock semantics (`WEB-01`–`WEB-06`).
- **Non-goals:** Ticket booking mutation UI, My Bookings history/cancellation UI, and Admin Event CRUD/add-seats UI (`build-web-booking-and-administration`, Change 11); Cal.com branding or pricing-plan copy; cloud image uploads; Redis or WebSockets.
- **Dependencies & risks:** Depends on `web-session`, `event-management` (`EVT-01`–`EVT-11`), and [apps/web/DESIGN.md](../../../apps/web/DESIGN.md). Updating auth chrome must keep existing `LoginForm`, `RegisterForm`, `ProtectedRoute`, `DashboardPage` test selectors, and Playwright E2E compatibility intact.
