# Spec Delta

## ADDED Requirements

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
