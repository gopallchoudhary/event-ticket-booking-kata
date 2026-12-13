# API and database guide

[Project setup](../README.md#local-setup) · [OpenAPI contract](openapi.yaml)

## API settings

Set `NODE_ENV` in the launching process to exactly `development`, `test` or `production`. An absent mode defaults to development. Blank or unsupported modes fail validation.

The API accepts `PORT` as ASCII digits from 1 through 65535. Leading zeros are allowed (`00080` means 80). Omit it for 8000. Empty, signed, padded, hexadecimal and exponent values fail validation.

Development reads optional `apps/api/.env`. Test mode reads only `apps/api/.env.test`. Production reads no local file. The launcher selects the mode even if a file contains `NODE_ENV`. An explicit process port wins over the file, including an invalid override. A missing file leaves the default available. Compose still requires its own credentials.

The API reads only the selected file's password for local PostgreSQL. Blank or missing local credentials disable the database. Production accepts only a process `DATABASE_URL` with a PostgreSQL scheme, host and database. Omit it for liveness only. A malformed value stops startup. Keep all database configuration out of Vite.

If startup reports an invalid setting, check the named process value first, then the selected file's port. For a file read failure, check permissions on the named API file. Restart after editing. Avoid printing or sharing private values.

## Public operations

See the [OpenAPI contract](openapi.yaml). No cookies or login are needed.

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

POST /api/auth/register with JSON name, email and password (8 Unicode characters minimum, 72 UTF-8 bytes maximum). A 201 profile requires a separate login. Duplicate email returns 409. See [auth contracts](openapi.yaml).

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

See [OpenAPI contract](openapi.yaml) for the `/api/events` endpoints. Public `GET /api/events` and `GET /api/events/search` (`q`, `category`, `from`, `to`, `includePast`) and `GET /api/events/:id` read active non-deleted events without acquiring inventory locks. Administrator mutations (`POST /api/events`, `PATCH /api/events/:id`, `POST /api/events/:id/seats`, and `DELETE /api/events/:id`) require configured `Origin` + `X-CSRF-Protection: 1` headers, authenticated `ADMIN` cookies, normalized `eventCode` uniqueness across active and soft-deleted events, canonical two-decimal `ticketPrice` strings, atomic seat increments via `/seats`, and restricted soft deletion blocked on any `CONFIRMED` booking (`409 EVENT_HAS_CONFIRMED_BOOKINGS`).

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
