# web-session Specification

## Purpose

Provide browser authentication flows, credentialed API transport, single-flight refresh, cross-tab session coordination, and protected routing in the React SPA without exposing credentials in browser storage.

## Requirements

### Requirement: WEB-01 Public client configuration

The web client SHALL read only public configuration (`VITE_API_URL`) and validate its origin and `/api` base URL at initialization without embedding or accepting server secrets, signing keys, or database credentials.

#### Scenario: Valid public API URL

- **GIVEN** a valid `VITE_API_URL` configured for the web app
- **WHEN** the web client initializes its API transport
- **THEN** requests target that configured base URL and no secret values appear in client configuration or built assets

#### Scenario: Reject invalid public API URL

- **GIVEN** a missing, empty, or malformed `VITE_API_URL`
- **WHEN** client configuration validation runs
- **THEN** configuration validation fails explicitly without falling back to an unsafe or opaque target

### Requirement: WEB-02 Credentialed transport and CSRF proof

Browser API requests MUST use `withCredentials` cookie transport without bearer headers or reading/writing tokens in `localStorage` or `sessionStorage`, and every state-changing authentication POST MUST include `X-CSRF-Protection: 1`.

#### Scenario: Send credentialed requests without browser storage tokens

- **GIVEN** a signed-in user interacting with the SPA
- **WHEN** the client executes authenticated reads and auth POST mutations
- **THEN** requests use cookie credentials, auth POST calls include `X-CSRF-Protection: 1`, and `localStorage` and `sessionStorage` contain zero access or refresh tokens

### Requirement: WEB-03 Sign-up and sign-in flows

The SPA SHALL provide accessible registration and sign-in forms using shared validation constraints, disable duplicate submissions while pending, require explicit sign-in after registration, and display safe field and server error states.

#### Scenario: Register then sign in

- **GIVEN** an unauthenticated visitor on the registration view
- **WHEN** they submit valid registration data
- **THEN** duplicate submission is blocked while pending, registration does not sign the user in automatically, and the UI transitions to sign-in with confirmation

#### Scenario: Surface invalid credentials and validation feedback

- **GIVEN** a visitor submitting malformed input or incorrect login credentials
- **WHEN** client validation or the API rejects the submission
- **THEN** accessible error feedback is rendered without clearing safe recovery controls or storing credentials

### Requirement: WEB-04 Single-flight refresh and retry

Protected API calls receiving `401 UNAUTHENTICATED` MUST share one in-flight `POST /api/auth/refresh` promise per tab and retry the original request at most once, excluding `/auth/` endpoints from automatic refresh interception.

#### Scenario: Coalesce concurrent 401 responses

- **GIVEN** two concurrent non-auth API requests in one tab that both fail with `401 UNAUTHENTICATED` after access expiry
- **WHEN** the response interceptor handles both failures
- **THEN** exactly one `POST /api/auth/refresh` request is sent, both failed requests retry once after refresh succeeds, and no infinite retry loop occurs

#### Scenario: Do not intercept auth endpoints

- **GIVEN** a `401` response from `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, or `/api/auth/me` during session checks
- **WHEN** the interceptor inspects the failed request
- **THEN** it does not trigger another refresh retry loop

### Requirement: WEB-05 Cross-tab session coordination

Multiple tabs on the same origin SHALL serialize refresh and logout operations across tabs using a Web Lock when available, recheck `/api/auth/me` after lock acquisition, and broadcast session-change events without transmitting token values.

#### Scenario: Coordinate overlapping tab refreshes

- **GIVEN** two open tabs on the same origin whose access cookies expire simultaneously
- **WHEN** both attempt session renewal
- **THEN** the Web Lock serializes renewal so the second tab rechecks `/api/auth/me` after the first tab finishes instead of replaying a retired refresh cookie
- **AND** cross-tab broadcasts contain only session state notices, never token values

#### Scenario: Propagate sign-out across tabs

- **GIVEN** two open authenticated tabs on the same origin
- **WHEN** the user signs out in one tab
- **THEN** `POST /api/auth/logout` executes under the session lock and other tabs clear their cached authenticated user state

### Requirement: WEB-06 Protected routes and logout

The SPA SHALL hydrate session state from `GET /api/auth/me`, restrict user-protected routes to signed-in callers and admin routes to `ADMIN` users, and return the user to `/login` when unauthenticated or after logout.

#### Scenario: Enforce user and admin route guards

- **GIVEN** an unauthenticated visitor, a signed-in `USER`, and a signed-in `ADMIN`
- **WHEN** each navigates to a protected route and an admin-only route
- **THEN** the visitor is redirected to `/login`, the `USER` accesses user routes but receives an authorization denial on admin routes, and the `ADMIN` accesses both

### Requirement: WEB-07 Event Tickets design system and chrome

The SPA SHALL apply the Event Tickets design system defined in `apps/web/DESIGN.md` across auth, catalog, and boundary views—white `#ffffff` canvas, `#111111` primary CTAs (`40px`, `8px` radius), `#f5f5f5` cards (`12px` radius), alternating surface bands, weight-600 `Inter` display headings with negative tracking (never `700`), `JetBrains Mono` metadata, and a `#101010` closing footer—with zero Cal.com copy or leftover starter `indigo-*` styling.

#### Scenario: Render design tokens across auth and protected surfaces

- **GIVEN** a visitor on `/login`, `/register`, `/dashboard`, or `/admin`
- **WHEN** the page renders interactive forms, alerts, cards, and footer landmarks
- **THEN** forms preserve all existing accessible labels and `WEB-03`/`WEB-06` flows inside `#f5f5f5` (`12px` radius, `24px`–`32px` padding, `#e5e7eb` hairline / soft elevation) auth and profile cards on `#ffffff` canvas, `#f8f9fa` pill groups, `#111111` focused text-input borders, `#374151` body / `#6b7280` & `#898989` muted ink, monochrome `#111111` links (`#3b82f6` reserved strictly for rare inline accents), and the `#101010` closing footer

#### Scenario: Keep semantic status and action hierarchy distinct

- **GIVEN** form validation errors, low-capacity/auth notices, pending mutations, or admin authorization denials
- **WHEN** feedback or action controls render
- **THEN** semantic error (`#ef4444`), warning (`#f59e0b`), and success (`#10b981`) banners appear cleanly with accessible `role="alert"` / `role="status"` semantics while primary buttons remain `#111111` (shifting to `#242424` active and `#e5e7eb` disabled without repeating identical band backgrounds consecutively)

### Requirement: WEB-08 Responsive navigation and public landing

The application shell SHALL extract `TopNav` (`64px` high, centered `1200px` container, brand link targeting `/`, and `36px` circular user-initials avatar badge when signed in), collapse below `768px` into an accessible mobile navigation toggle whose expanded sheet mounts only when open, and serve the public catalog at `/` and `/events` while keeping `/dashboard` and `/admin` protected per `WEB-06`.

#### Scenario: Adapt navigation controls by session state and viewport

- **GIVEN** anonymous, `USER`, and `ADMIN` visitors at desktop and mobile (`< 768px`) viewports
- **WHEN** `TopNav` renders and a mobile visitor toggles the menu
- **THEN** `/` and `/events` remain accessible without login, anonymous callers see `Sign in` and `Register`, signed-in callers see `Dashboard`, a `36px` `avatar-circle` initials indicator, and a single accessible `Sign out` button at desktop width, only `ADMIN` sees `Admin`, and mobile links mount inside the open `< 768px` sheet without horizontal overflow
