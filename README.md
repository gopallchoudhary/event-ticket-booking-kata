# Event Ticket Booking System

This Incubyte kata starts with a strict TypeScript workspace for an Express API and a React SPA. The API supports authentication, event management and search, ticket booking, booking history and cancellation, while the SPA provides authentication flows, public hero event discovery, URL-synced catalog filtering, event detail views, idempotent ticket checkout, booking history and whole-booking cancellation, and `ADMIN` event management.

See the [production API deployment guide](docs/deployment.md) for GitHub Actions, Docker Hub, EC2, Traefik, Neon and the manually managed server environment.

## Local setup

Use Node.js 24, pnpm 11.25.0, Git and Docker with Compose. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm -r list --depth -1
pnpm dev
```

The API listens on port 8000 by default. Try /api/health and /api/ready. Open the URL printed by Vite (normally http://localhost:5173). Stop both processes with Ctrl+C. To run them separately, use `pnpm --filter api dev` and `pnpm --filter web dev` in separate terminals.

## API settings

Set `NODE_ENV` in the launching process to exactly `development`, `test` or `production`. An absent mode defaults to development. Blank or unsupported modes fail validation.

The API accepts `PORT` as ASCII digits from 1 through 65535. Leading zeros are allowed (`00080` means 80). Omit it for 8000. Empty, signed, padded, hexadecimal and exponent values fail validation.

Development reads optional `apps/api/.env`. Test mode reads only `apps/api/.env.test`. Production reads no local file. The launcher selects the mode even if a file contains `NODE_ENV`. An explicit process port wins over the file, including an invalid override. A missing file leaves the default available. Compose still requires its own credentials.

The API reads only the selected file's password for local PostgreSQL. Blank or missing local credentials disable the database. Production accepts only a process `DATABASE_URL` with a PostgreSQL scheme, host and database. Omit it for liveness only. A malformed value stops startup. Keep all database configuration out of Vite.

If startup reports an invalid setting, check the named process value first, then the selected file's port. For a file read failure, check permissions on the named API file. Restart after editing. Avoid printing or sharing private values.

## Workspace

- `apps/api` hosts HTTP routing, middleware and dependency wiring. `apps/web` contains the browser client.
- `packages/contracts` is for browser-safe DTOs and schemas. `packages/services` owns use cases and repository interfaces.
- `packages/repositories` implements the storage probe with Prisma. `packages/db` owns the generated client, schema and migrations. Keep this workspace and its dependencies available when running the built API with Node 24.
- `packages/eslint-config` and `packages/typescript-config` provide shared tooling.

## Quality checks

Run these commands from the root. The first four are read-only with respect to source files.

| Command             | Result                                                                    |
| ------------------- | ------------------------------------------------------------------------- |
| `pnpm format:check` | Check source and configuration formatting                                 |
| `pnpm lint`         | Lint both apps and shared packages                                        |
| `pnpm check-types`  | Check both apps, shared source and test tooling in strict mode            |
| `pnpm build`        | Build `apps/api/dist/index.js` and `apps/web/dist/index.html` with assets |
| `pnpm format`       | Rewrite formatting in place, excluding AI exports                         |

## Tests

Run from the root. Each explicit command exits unsuccessfully if no tests match or a test fails. Backend unit, backend integration, frontend component, and Playwright E2E suites are active. Generate the client first.

| Command                 | Discovery and prerequisites                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:unit`        | `tests/unit/**/*.test.ts` in each app or package. No database or network required.                                                                                                                                  |
| `pnpm test:integration` | `tests/integration/**/*.test.ts` in each app or package. Persistence tests require the isolated test database and `pnpm db:migrate:test`.                                                                           |
| `pnpm test:component`   | `apps/web/tests/component/**/*.test.{ts,tsx}` with React Testing Library and jsdom                                                                                                                                  |
| `pnpm test:e2e`         | Playwright `*.spec.ts` journeys under the root `tests/e2e/`. Install Chromium with `pnpm exec playwright install chromium --only-shell`. Exercises real built API, Vite preview SPA, and `tickets_test` PostgreSQL. |
| `pnpm test:coverage`    | Unit-only backend V8 coverage. Open `coverage/unit/index.html` after a successful run.                                                                                                                              |

Keep integration tests out of unit directories. Supertest can exercise the Express app in process. Use actual PostgreSQL for repository behavior and independent connections for contention tests.

## Local PostgreSQL

The scaffold can start without a database. To prepare PostgreSQL 17, copy the examples below only where a local file does not already exist. Keep existing values and add missing keys manually.

| Example                      | Local file           | Setting                                        |
| ---------------------------- | -------------------- | ---------------------------------------------- |
| `apps/api/.env.example`      | `apps/api/.env`      | Set `KATA_DEV_PASSWORD` for development        |
| `apps/api/.env.test.example` | `apps/api/.env.test` | Set a different `KATA_TEST_PASSWORD` for tests |
| `apps/web/.env.example`      | `apps/web/.env`      | Public API URL only                            |

Use unique, randomly generated passwords. Avoid exporting these keys in the shell because Compose gives shell variables precedence. Keep the project name, environment file and override together. Each project owns a separate volume.

Start development on `127.0.0.1:55432` and check that the query returns `tickets_dev`.

```sh
docker compose -p tickets-dev --env-file apps/api/.env -f compose.yaml -f compose.dev.yaml up -d --wait
docker compose -p tickets-dev --env-file apps/api/.env -f compose.yaml -f compose.dev.yaml exec -T postgres psql -U tickets_dev -d tickets_dev -Atc "SELECT current_database()"
```

Start tests on `127.0.0.1:55433` and check that the query returns `tickets_test`.

```sh
docker compose -p tickets-test --env-file apps/api/.env.test -f compose.yaml -f compose.test.yaml up -d --wait
docker compose -p tickets-test --env-file apps/api/.env.test -f compose.yaml -f compose.test.yaml exec -T postgres psql -U tickets_test -d tickets_test -Atc "SELECT current_database()"
```

Stop either project independently, retaining its data.

```sh
docker compose -p tickets-test --env-file apps/api/.env.test -f compose.yaml -f compose.test.yaml stop
docker compose -p tickets-dev --env-file apps/api/.env -f compose.yaml -f compose.dev.yaml stop
```

PostgreSQL uses the supplied password during first initialization. Editing an environment file alone does not rotate a password stored in an existing volume.

## Continuous integration

[Verify workspace](.github/workflows/verify.yml) runs on pushes and pull requests. It installs locked dependencies, checks formatting, lint and types, builds both apps and verifies the test database name on a fresh runner.

Before database setup, the required `pnpm test:coverage` and `pnpm test:component` steps run the backend unit suite with V8 and the frontend React Testing Library component suite. A failed assertion or empty suite fails that revision. Guarded test migration and uncached integration tests follow database setup. Playwright browser E2E journeys are verified locally via `pnpm test:e2e` and remain pending in the hosted workflow.

## My AI Usage

OpenAI Codex CLI helped design and implement the API release workflow, Docker image, Neon target checks, Traefik routing, rollback tests and deployment guide. Verification used disposable local containers. Live production rollout remains separate.

I used OpenAI Codex CLI to compare the assessment with the starter workspace, explore booking races and token rotation, and write the first OpenSpec proposal and its acceptance scenarios. During foundation setup Codex also configured file protection and checked sample exports through Git. The four original scaffold commits were manual.

Codex aligned the TypeScript and lint tooling, configured the test runners and GitHub Actions, and verified the build cache and database isolation. It used temporary passing and failing samples to check the runners. These samples are excluded from application test results.

For API configuration, Codex drafted the OpenSpec scenarios, wrote and ran failing tests before implementing validation and startup changes, and enabled unit coverage in CI. I selected the supported modes and decimal-only port syntax with leading zeros.

For the API and database foundation, Codex drafted the migrations and probe implementation, wrote and ran tests through separate RED and GREEN commits, and checked the built API during a PostgreSQL outage. I selected the four-table scope, optional database startup, normalized uniqueness and rejection of excess price precision. See [verification results and commit pairs](docs/api-database-verification.md).

For user authentication and session management, OpenAI Codex CLI drafted the proposal, spec deltas, design and task breakdown and implemented tasks 1.1 through 6.8 through RED, GREEN, documentation and refactor commits (through `c15b23d`). Google Antigravity completed tasks 7.1 through 7.3: clean-checkout CI reproduction, combined V8 coverage verification, built-API lifecycle, CSRF and outage-recovery checks, OpenSpec strict validation and verification documentation. See [authentication verification results and commit pairs](docs/user-authentication-verification.md).

For session security and web authentication (`implement-session-security`), Google Antigravity drafted the OpenSpec delta specs, design and task list, and implemented refresh-token reuse revocation, public web configuration, credentialed Axios transport, Web Lock / `BroadcastChannel` session coordination, React forms/guards, CI component activation and Playwright E2E verification across separate RED and GREEN commits. See [session security verification results and commit pairs](docs/session-security-verification.md).

For event management, event search, ticket allocation, and booking management, OpenAI Codex CLI and Google Antigravity implemented the vertical slices through separate RED and GREEN commits (`implement-event-management` and `implement-booking-management`, where Codex completed Tasks 1.1–5.3 through `26e57c0` and Google Antigravity completed Task 5.4 documentation and Change 09 backend verification Tasks 6.1–6.2). See [event management verification](docs/event-management-verification.md), [event search verification](docs/event-search-verification.md), [ticket booking verification](docs/ticket-booking-verification.md), and [booking management verification](docs/booking-management-verification.md).

For web authentication styling and public event catalog discovery (`build-web-authentication-and-events`), Google Antigravity reconciled the OpenSpec artifacts with `apps/web/DESIGN.md` and implemented Tailwind v4 `@theme` design tokens, offline `@fontsource/inter` and `@fontsource/jetbrains-mono` typography, shared UI primitives, scoped MSW helpers, `EventsApi`/TanStack Query hooks, `CatalogFilters` with URL search-param synchronization, `EventsPage`, `EventDetailPage`, `TopNav`/`SiteFooter`, and auth page chrome continuity with `LoginPage` return-path validation across separate RED and GREEN commits. See [web authentication and events verification](docs/web-authentication-and-events-verification.md).

For web booking checkout, booking history/cancellation, and administrator event management (`build-web-booking-and-administration`), Google Antigravity reconciled the OpenSpec specs/design/tasks with `apps/web/DESIGN.md`, extracted shared query-key, API-error, `SelectField`, and `ConfirmActionPanel` utilities, and implemented `bookingsApi`/TanStack Query hooks, idempotent `BookingCheckoutPanel` checkout on `EventDetailPage`, `MyBookingsSection` on `/dashboard` and `/bookings` with `Escape`-dismissible two-step whole-booking cancellation, and `AdminEventsWorkspace` on `/admin` (Create, metadata-only Edit, atomic `+addSeats`, and guarded Soft Delete) across separate RED and GREEN commits. See [web booking and administration verification](docs/web-booking-and-administration-verification.md).

Both the OpenAI Codex CLI sessions and the active Google Antigravity session are pending export under [prompts/](prompts/) (which currently contains only `.gitkeep`). Before submission, preserve each complete tool-native history under [prompts/](prompts/) or include a permitted public share link. Only credentials, personal information and local paths may be redacted. Do not reformat, summarize or convert the exports.

Personal reflection is pending author review.

## Public operations

See the [OpenAPI contract](docs/openapi.yaml). No cookies or login are needed.

| Request         | Result                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| GET /api/health | 200 with {"status":"ok"} even during an outage                                                                         |
| GET /api/ready  | 200 with {"status":"ready"} following a successful read-only schema check, otherwise 503 with {"status":"unavailable"} |

Readiness checks all four tables on every request with a two-second budget and Cache-Control set to no-store. Missing credentials, failed access and an incomplete schema all keep the process live. A later successful check restores readiness.

API failures use a JSON error object with a code and a safe message. Malformed JSON returns 400 INVALID_JSON, unmatched API paths return 404 NOT_FOUND and unexpected request failures return 500 INTERNAL_ERROR.

## Database tooling

Use Node 24 and the frozen workspace install. Prisma CLI, client and PostgreSQL adapter are pinned to 7.10.1 with pg 8.23.1. Allow the pinned Prisma and engine install scripts. Generate from packages/db/prisma/schema.prisma after installing or changing the schema. Generated sources stay local. Validation and generation require no credentials.

After starting the corresponding Compose project run `pnpm db:migrate:dev` or `pnpm db:migrate:test`. Each command verifies the exact local address, authenticated role, database and public schema before deploying the same packages/db/prisma/migrations history. Check the selected file and database identity if deployment fails. Startup never migrates or resets storage.

Integration fixtures verify the authenticated test identity inside each transaction. Most roll back. Committed fixture groups reserve a random UUID shared by their rows and delete only that ID, children first, in teardown. Never reset shared tables. Interrupted processes can leave fixtures behind.

Users own sessions and bookings. Events retain booking history through restrictive foreign keys. The migrations enforce normalized email and event code uniqueness, exact per-user retry keys, valid statuses, seat bounds and exact numeric prices with at most two fractional digits. They also maintain update timestamps. Booking transactions coordinate inventory and confirmed quantities. These row checks alone cannot enforce that aggregate.

## Authentication setup

Keep both JWT_ACCESS_SECRET and WEB_ORIGIN unset to disable authentication while retaining public probes. Configure both together in the selected API file for local use, or in the production process. Generate a private 32-byte key as 64 hex digits with Node crypto.randomBytes(32).toString("hex"). Use a different key per environment. Set WEB_ORIGIN to the exact web origin such as http://localhost:5173, without a trailing slash. Production requires HTTPS. Keep these settings out of Vite. Blank, partial and invalid values stop startup.

Send the configured Origin and `X-CSRF-Protection: 1` on every authentication POST. Send registration and login as application/json. Use credentialed requests from the configured site. OPTIONS preflight permits GET, POST and these headers. Missing browser proof returns 403 CSRF_REJECTED. Wrong media returns 415 UNSUPPORTED_MEDIA_TYPE.

POST /api/auth/register with JSON name, email and password (8 Unicode characters minimum, 72 UTF-8 bytes maximum). A 201 profile requires a separate login. Duplicate email returns 409. See [auth contracts](docs/openapi.yaml).

POST /api/auth/login with email and password. A successful login returns the profile and sets host-only HttpOnly SameSite=Lax cookies access_token (/api, 15 minutes) and refresh_token (/api/auth, seven days). HTTPS uses Secure. Use the same site for the API and web origin. Invalid credentials return 401.

GET /api/auth/me requires the access cookie. It returns the current profile and role. Protected routes check session validity on every request. Missing access returns 401 and insufficient privileges return 403.

For a local administrator start and migrate the development database. In a private development process supply ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD and run `pnpm db:seed:admin`. Clear those variables afterward. The command verifies the local database, role and schema and refuses existing accounts. Never put operator credentials in command arguments, Vite or version control.

### Refresh and logout

POST /api/auth/refresh with the current refresh cookie to replace both credentials and receive the public profile. The original seven-day deadline stays fixed. Replaying any retired refresh credential revokes that session immediately (leaving other devices intact) and returns 401 INVALID_REFRESH without changing cookies, rendering both the replayed token and any active replacement unusable. If a committed replacement is lost, sign in again.

POST /api/auth/logout revokes the current session and clears both cookie paths with 204. A valid access token takes priority. With absent or expired access the current refresh token identifies the session. Invalid proof returns 401 UNAUTHENTICATED. Session checks after revocation immediately reject even an unexpired JWT. Other devices remain signed in.

The React client uses Axios with credentials, one shared refresh promise per instance and a same-origin Web Lock (`ticket-session-refresh`) across tabs when available. It rechecks `/api/auth/me` after acquiring the lock, broadcasts only session state notices over `BroadcastChannel("ticket-auth-channel")`, retries a failed protected operation at most once and excludes `/auth/` calls from automatic refresh interception. No tokens are stored in `localStorage` or `sessionStorage`. Logout runs under the same session lock and broadcasts `LOGOUT` across tabs.

## Web SPA routes

The Vite + React SPA bundles offline `@fontsource/inter` and `@fontsource/jetbrains-mono` typography and serves both public catalog views and protected session surfaces:

- `/` and `/events`: Public hero discovery band, category pill tabs, URL-synchronized multi-criteria catalog search (`q`, literal `name`/`venue`, `minPrice`/`maxPrice`, timezone-aware `from`/`to`, `includePast`), and responsive event cards.
- `/events/:id`: Client UUID-gated single-event detail view showing schedule, venue, canonical `ticketPrice`, remaining capacity or `Sold out`, sign-in return CTA for guests, and authenticated `POST /api/events/:id/book` checkout with `Idempotency-Key` retry safety.
- `/login` and `/register`: Account sign-in (validating safe internal `state.from` targets) and registration flows.
- `/dashboard` and `/bookings`: Cookie-authenticated user workspace showing session details and `My Bookings` (`GET /api/bookings/me`) with booking-time price snapshots and inline `Escape`-dismissible two-step whole-booking cancellation (`POST /api/bookings/:id/cancel`).
- `/admin`: `ADMIN`-guarded administrator event console (`ProtectedRoute`, `GET /api/events?includePast=true`, Create event, metadata-only Edit, atomic `+addSeats` allocation, and confirmation-gated Soft Delete).

## Event management

See [OpenAPI contract](docs/openapi.yaml) for the `/api/events` endpoints. Public `GET /api/events` and `GET /api/events/search` (`q`, `category`, `from`, `to`, `includePast`) and `GET /api/events/:id` read active non-deleted events without acquiring inventory locks. Administrator mutations (`POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, and `DELETE /api/events/:id`) require configured `Origin` + `X-CSRF-Protection: 1` headers, authenticated `ADMIN` cookies, normalized `eventCode` uniqueness across active and soft-deleted events, canonical two-decimal `ticketPrice` strings, atomic seat increments via `/seats`, and restricted soft deletion blocked on any `CONFIRMED` booking (`409 EVENT_HAS_CONFIRMED_BOOKINGS`).

Both public list paths return `{"events":[]}` when nothing matches. For example, `GET /api/events/search?q=summit&category=CONFERENCE` matches upcoming conferences containing “summit” in the name, venue or code, ignoring case. Sold-out events remain visible. Deleted events never appear. Pass `includePast=true` to include started events. Timezone-aware date bounds are inclusive. Results sort by start time and then UUID, both ascending. Invalid queries return `400 VALIDATION_ERROR` and missing storage returns `503 EVENTS_UNAVAILABLE`.

Use `?name=jazz%20100%25&venue=civic_hall%21` to match “Jazz 100%” in the name and “Civic_Hall!” in the venue. Each filter matches a literal substring ignoring case. Supply nonblank text up to 160 characters for names and 200 for venues after trimming. Repeated parameters are invalid.

Combine filters on either path. This example matches concerts with “jn” in the code, name or venue, “jazz” in the name and “hall” in the venue. The timestamps represent the same instant (`%2B` encodes the offset sign).

```http
GET /api/events/search?q=jn&name=jazz&venue=hall&category=CONCERT&from=2040-06-01T18:00:00Z&to=2040-06-01T19:00:00%2B01:00&minPrice=15&maxPrice=20
```

Both time and current ticket price ranges include their endpoints. Either bound can stand alone. Equal bounds select exact matches. Supply nonnegative decimal prices with up to two fractional digits and no redundant leading zeros. Reversed ranges and excess precision return 400.

## Ticket allocation

A booking locks one event in PostgreSQL at Read Committed. After any wait, the conditional seat deduction samples database time at millisecond precision. The event must start strictly later. The same instant becomes `bookedAt`. The locked price and exact total are recorded with the deduction in one transaction. An abort undoes both.

Only confirmed deadlocks and serialization aborts get one automatic retry in a new transaction. Timeouts and uncertain commit responses require a client retry with the same key. A committed booking remains bound to its owner and key even after cancellation.

### Book tickets

After login, send the access cookie and configured Origin. Both USER and ADMIN book for themselves. Generate a unique key for each intention (1–128 visible ASCII characters excluding commas). This example assumes the listed event exists.

```http
POST /api/events/b10afbdd-c805-400d-923b-072723ca7031/book
Origin: http://localhost:5173
Cookie: access_token=<access cookie from login>
Content-Type: application/json
X-CSRF-Protection: 1
Idempotency-Key: 48d4d6b1-1352-4354-9103-369a01705ef6

{"tickets":2}
```

A new booking returns 201. Example response for a 19.99 ticket

```json
{
  "id": "93061dd4-dc50-4b6e-9afa-a324291d0401",
  "eventId": "b10afbdd-c805-400d-923b-072723ca7031",
  "userId": "4bb0bf85-cabf-4545-a586-3a6adcb24415",
  "tickets": 2,
  "ticketUnitPrice": "19.99",
  "totalPrice": "39.98",
  "status": "CONFIRMED",
  "bookedAt": "2026-12-13T08:00:00.000Z",
  "cancelledAt": null
}
```

Repeating this request returns 200 with the current status and original price snapshot, even after sellout or start. Changing the event or quantity on that key returns 409 IDEMPOTENCY_CONFLICT. A rejected request with no committed booking consumes no key. Insufficient seats or an event already started returns 409. Missing or deleted events return 404. Invalid fields or a missing key return 400, for example `{"error":{"code":"VALIDATION_ERROR","message":"Invalid booking key."}}`. See the OpenAPI operation for authentication and availability errors.

## My bookings

Send the access cookie with `GET /api/bookings/me` without query parameters (`400 VALIDATION_ERROR` rejects query arguments). An empty history returns `{"bookings":[]}`. Results include only your bookings, newest first, then descending booking ID. Each entry pairs the booking-time price snapshot with the current event summary and a read-time `canCancel` hint (`Cache-Control: no-store`). Because an administrator can reschedule an event after history is read, treat `canCancel` as advisory only.

### Cancel a booking

Send the access cookie, configured `Origin`, and `X-CSRF-Protection: 1` with no payload or an empty JSON object (`{}`). Unlike booking creation, cancellation takes no `Idempotency-Key` header and rejects unknown body fields (`400 VALIDATION_ERROR`, `"Cancellation accepts no fields."`).

```http
POST /api/bookings/93061dd4-dc50-4b6e-9afa-a324291d0401/cancel
Origin: http://localhost:5173
Cookie: access_token=<access cookie from login>
X-CSRF-Protection: 1
```

Cancellation locks the event before the booking and checks the latest start after both waits. At or after that start cancellation is refused (`409 EVENT_ALREADY_STARTED`). A successful request transitions `CONFIRMED` to `CANCELLED`, restores the entire booked quantity in the same transaction, preserves the original prices, timestamps, and idempotency key, and returns `200` with `Cache-Control: no-store`:

```json
{
  "id": "93061dd4-dc50-4b6e-9afa-a324291d0401",
  "userId": "4bb0bf85-cabf-4545-a586-3a6adcb24415",
  "eventId": "b10afbdd-c805-400d-923b-072723ca7031",
  "tickets": 2,
  "ticketUnitPrice": "19.99",
  "totalPrice": "39.98",
  "status": "CANCELLED",
  "bookedAt": "2026-12-13T08:00:00.000Z",
  "cancelledAt": "2026-12-13T09:15:00.000Z"
}
```

Missing or another user's bookings return identical `404` payloads (`{"error":{"code":"BOOKING_NOT_FOUND","message":"Booking not found."}}`) for both `USER` and `ADMIN` callers. A repeat request keeps the original cancellation time and returns `409 BOOKING_ALREADY_CANCELLED` (`{"error":{"code":"BOOKING_ALREADY_CANCELLED","message":"Booking already cancelled."}}`), even after event start or soft deletion. Missing or untrusted browser proof returns `403 CSRF_REJECTED`, invalid sessions return `401 UNAUTHENTICATED`, malformed JSON returns `400 INVALID_JSON`, nonempty non-JSON payloads return `415 UNSUPPORTED_MEDIA_TYPE`, and missing storage or auth configuration returns `503 EVENTS_UNAVAILABLE` or `503 AUTH_UNAVAILABLE`. If a response is lost in transit, inspect `GET /api/bookings/me` to confirm whether `CANCELLED` committed.
