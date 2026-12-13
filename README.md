# Event Ticket Booking System

[Live application](https://eventbooking.gopalchoudhary.dev) · [API reference](docs/api-guide.md) · [OpenAPI](docs/openapi.yaml) · [Test report](#test-report) · [My AI Usage](#my-ai-usage)

This is my full-stack submission for the Incubyte TDD Kata. Visitors can search upcoming events by name, venue, category, date and price. Signed-in users can book general-admission tickets, view their booking history and cancel a whole booking before the event begins. Administrators can create events, edit details, add seats and remove events that have no confirmed bookings.

**What happens when two people want the last tickets?** If four seats remain and two customers each request three, PostgreSQL confirms only one booking. The inventory update and booking record commit together. A retry with the same user, request and idempotency key returns the existing booking. Cancellation restores seats exactly once, and later price changes leave the original booking total intact.

The app records reservations directly. Browsing holds no seats, and the project does not process payments or assign numbered seats.

## Screenshots

These captures show the built React app connected to the local Express API and PostgreSQL with sample data. Select an image to see it at full size.

| Browse and filter events                                                                                           | Reserve tickets                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| [![Catalog with category filters and upcoming events](docs/screenshots/catalog.png)](docs/screenshots/catalog.png) | [![Confirmation for two Blue Hour Jazz tickets](docs/screenshots/checkout.png)](docs/screenshots/checkout.png)          |
| **Review a booking and its cancellation option**                                                                   | **Manage events as an administrator**                                                                                   |
| [![My Bookings with the confirmed reservation](docs/screenshots/bookings.png)](docs/screenshots/bookings.png)      | [![Admin workspace with event creation and inventory controls](docs/screenshots/admin.png)](docs/screenshots/admin.png) |

## Local setup

Install Git, Node.js 24, pnpm 11.25.0 and Docker with the Compose plugin. Start Docker. The shell examples use Bash or Git Bash on Windows. Run commands from the repository root unless indicated otherwise.

### 1. Install dependencies

```bash
git clone https://github.com/gopallchoudhary/event-ticket-booking-kata.git
cd event-ticket-booking-kata
pnpm install --frozen-lockfile
pnpm db:generate
```

### 2. Configure both apps

On a fresh checkout, copy the example files. Keep existing local files if you have already configured the project.

```bash
cp -n apps/api/.env.example apps/api/.env
cp -n apps/api/.env.test.example apps/api/.env.test
cp -n apps/web/.env.example apps/web/.env
```

Run the following command **three times**. Use a different output for each database password and the development JWT key.

```bash
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Edit the files below. Replace the placeholders, uncomment the auth settings and keep secrets out of version control.

**Backend** · `apps/api/.env`

```dotenv
PORT=8000
KATA_DEV_PASSWORD=<first random value>
JWT_ACCESS_SECRET=<second random value>
WEB_ORIGIN=http://localhost:5173
```

**Test database** · `apps/api/.env.test`

```dotenv
KATA_TEST_PASSWORD=<third random value>
```

**Frontend** · `apps/web/.env`

```dotenv
VITE_API_URL=http://localhost:8000/api
```

Leave `NODE_ENV` unset for development. Keep the web origin exact, without a trailing slash. Vite exposes `VITE_` values to the browser. Only the API base URL belongs there.

### 3. Start PostgreSQL and run migrations

```bash
docker compose -p tickets-dev --env-file apps/api/.env -f compose.yaml -f compose.dev.yaml up -d --wait
pnpm db:migrate:dev
```

This creates the development database on `127.0.0.1:55432`. The migration command checks the target before applying the committed schema. Starting the API does not migrate or reset the database.

### 4. Run the backend and frontend

Start both with `pnpm dev`, or run these commands in separate terminals.

| Service     | Command                 | Check                                                                                                                             |
| ----------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Express API | `pnpm --filter api dev` | [Health](http://localhost:8000/api/health) and [database readiness](http://localhost:8000/api/ready) should both return HTTP 200. |
| React SPA   | `pnpm --filter web dev` | Open [localhost:5173](http://localhost:5173).                                                                                     |

If readiness returns 503, check the database container, password and migrations. PostgreSQL uses the initial password when it creates the volume. Editing the file later does not change the database password. If Vite chooses another port, free port 5173 or update `WEB_ORIGIN` to match and restart the API.

### 5. Create an event and try the booking flow

A fresh database starts empty. Public registration always creates a `USER`. In another terminal, provision a local administrator with a new email. Use a password with at least eight characters and no more than 72 UTF-8 bytes.

```bash
export ADMIN_NAME="Local Admin"
export ADMIN_EMAIL="admin@example.test"
read -rs -p "Local admin password: " ADMIN_PASSWORD
echo
export ADMIN_PASSWORD
pnpm db:seed:admin
unset ADMIN_NAME ADMIN_EMAIL ADMIN_PASSWORD
```

1. [Sign in](http://localhost:5173/login) as the administrator and open the [admin workspace](http://localhost:5173/admin). Create a future event with a price and available seats.
2. Sign out, [register](http://localhost:5173/register) with a different email and sign in. Registration requires a separate login.
3. Open the event, select a quantity and choose **Reserve tickets**. Check the original total in [My Bookings](http://localhost:5173/bookings).
4. Cancel the booking and return to the catalog to see the seats restored.

Stop the apps with Ctrl+C. To stop PostgreSQL while keeping its data, run

```bash
docker compose -p tickets-dev --env-file apps/api/.env -f compose.yaml -f compose.dev.yaml stop
```

## Architecture

The pnpm and Turborepo workspace uses strict TypeScript. Express controllers receive service interfaces through constructor injection. Services own the repository interfaces, and the API wires them to Prisma implementations.

| Workspace               | Responsibility                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `apps/web`              | React, Vite, React Router, Tailwind CSS, Axios, TanStack Query and React Hook Form         |
| `apps/api`              | Express 5 routes, validation, authorization, cookies, error handling and dependency wiring |
| `packages/contracts`    | Browser-safe Zod schemas and shared API types                                              |
| `packages/services`     | Business rules, use cases and repository interfaces                                        |
| `packages/repositories` | Queries, transactions, row locks and conditional updates                                   |
| `packages/db`           | Prisma client, migrations and PostgreSQL constraints                                       |

The API uses short-lived JWTs and rotating refresh tokens in HTTP-only cookies. Protected requests check the active session, and state-changing requests require the configured origin and CSRF header. See the [API guide](docs/api-guide.md) for session policies, filters, examples and failure responses, and [OpenSpec](openspec/specs/) for behavioral requirements.

## Running the tests

Use a separate PostgreSQL 17 database on `127.0.0.1:55433`. Keep test credentials separate from development and production.

```bash
docker compose -p tickets-test --env-file apps/api/.env.test -f compose.yaml -f compose.test.yaml up -d --wait
pnpm db:migrate:test
pnpm test:unit
pnpm test:integration
pnpm test:component
```

Stop local API and Vite processes before the browser suite. The Playwright fixture starts the built API and Vite preview on ports 8000 and 5173, temporarily supplies test authentication settings and restores the test file during teardown.

```bash
pnpm build
pnpm exec playwright install chromium --only-shell
pnpm test:e2e
```

Run `pnpm test:coverage` for unit-only backend coverage. For the combined report below, keep the test database running and run

```bash
pnpm exec vitest run --project unit --project integration --maxWorkers=1 --coverage --coverage.reportsDirectory=coverage/readme
docker compose -p tickets-test --env-file apps/api/.env.test -f compose.yaml -f compose.test.yaml stop
```

Open `coverage/readme/index.html` for the local V8 report. Additional checks are `pnpm format:check`, `pnpm lint`, `pnpm check-types` and `pnpm build`.

## Test report

**307 tests passed across 48 files** in the final local runs on 13 December 2026, using application revision [`72fd5fd`](https://github.com/gopallchoudhary/event-ticket-booking-kata/commit/72fd5fd), Node.js 24.23.0, pnpm 11.25.0, PostgreSQL 17 and Chromium.

| Suite                                                                | Files | Passed | Failed | Duration |
| -------------------------------------------------------------------- | ----: | -----: | -----: | -------: |
| Vitest unit and integration, including Supertest and real PostgreSQL |    36 |    263 |      0 | 108.03 s |
| React Testing Library components                                     |    11 |     41 |      0 |  68.22 s |
| Playwright browser journeys                                          |     1 |      3 |      0 |   18.0 s |

The initial parallel coverage run passed 262 of 263 tests. The release readiness recovery test exceeded Vitest's five-second timeout. The complete one-worker rerun above passed with the original timeout and assertions.

**Combined V8 coverage** measures TypeScript under `apps/api/src` and `packages/*/src`. It excludes the React app, generated Prisma client and operator scripts.

| Lines            | Functions        | Branches         | Statements       |
| ---------------- | ---------------- | ---------------- | ---------------- |
| 98.74% (708/717) | 99.52% (211/212) | 93.45% (414/443) | 97.03% (752/775) |

The database suites exercise competing bookings, retries, rollback, price changes and concurrent cancellation. The three automated browser journeys cover registration and session persistence, user versus administrator permissions, and cross-tab refresh and logout. Booking and admin interactions have component and API coverage. The screenshot walkthrough is separate from the automated browser count.

See the [booking concurrency checks](docs/ticket-booking-verification.md), [booking management tests](docs/booking-management-verification.md) and [web verification notes](docs/web-booking-and-administration-verification.md) for earlier milestones.

## Delivery

[GitHub Actions](.github/workflows/verify.yml) checks formatting, lint, types, builds, unit coverage, components and PostgreSQL integration on pushes and pull requests. Playwright runs locally. Verified pushes to `main` publish a Docker image and deploy the API to EC2 behind Traefik. The frontend is hosted separately on Vercel. See the [successful workflow for the tested commit](https://github.com/gopallchoudhary/event-ticket-booking-kata/actions/runs/49121694656) and [deployment guide](docs/deployment.md).

## My AI Usage

I used [ChatGPT](https://chatgpt.com/) for research and brainstorming. I used Codex CLI with GPT 6.3 Astra at high effort to plan the project and work through the architecture. I then used both Codex CLI and the Google Antigravity app for implementation. I split the OpenSpec changes roughly evenly between the two tools. Some changes involved both.

| OpenSpec work             | Codex CLI                    | Google Antigravity              |
| ------------------------- | ---------------------------- | ------------------------------- |
| Explore and propose       | GPT 6.3 Astra, high effort   | Gemini 4 Hydrogen, xhigh effort |
| Apply, update and archive | GPT 6.3 Astra, medium effort | Gemini 4 Hydrogen, high effort  |

I found **OpenSpec and Codex CLI** the most helpful. I used OpenSpec to turn decisions into scenarios and tasks, then used Codex CLI to write failing tests, implement changes and check the results. One example was the decision to return the original booking on an identical retry, even after cancellation. Another was reproducing a login failure with a delayed PostgreSQL connection before changing the connection timeout.

Codex CLI also helped with database constraints, concurrency tests, CI/CD and this README. Antigravity worked on session coordination, the React catalog, checkout, booking history and admin screens. The [authentication](docs/user-authentication-verification.md), [booking management](docs/booking-management-verification.md) and [web booking](docs/web-booking-and-administration-verification.md) verification notes record specific testing and implementation work.

See the [change-by-change AI contributions](docs/ai-contributions.md) for more detail. The first four scaffold commits were manual. Git history preserves separate RED and GREEN commits and AI co-author credits. Complete conversation exports or permitted share links for ChatGPT, Codex CLI and Antigravity are still pending in [prompts/](prompts/).
