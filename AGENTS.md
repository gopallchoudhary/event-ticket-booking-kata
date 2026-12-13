<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Project Guidelines — Incubyte Event Ticket Booking Kata

## 1. Purpose and sources of truth

This is a fresh, original submission for the Incubyte TDD Kata: Event Ticket Booking System. Prioritize genuine test-driven development, correct business behavior, maintainable code, SOLID design, and transparent AI usage over feature count or architectural complexity.

- The assessment requirements are authoritative. OpenSpec captures the agreed requirements, architecture, acceptance criteria, design decisions, and implementation tasks. This file governs how agents work across the repository.
- Read the relevant OpenSpec artifacts before implementing a change. Do not silently alter requirements, introduce dependencies, or expand scope. Report material contradictions or unresolved business decisions to the user before proceeding with affected work.
- Preserve the Turborepo-managed block above. Inspect installed versions and their relevant documentation before using version-sensitive APIs or commands.
- Do not reuse another Incubyte kata repository or copy implementation code from other developers or repositories. The first commit must be after receipt of the assessment; never backdate commits.

## 2. Architecture and coding standards

Respect the agreed pnpm/Turborepo workspace structure, TypeScript strict mode, Express REST API, React/Vite SPA, and PostgreSQL/Prisma persistence. OpenSpec owns the detailed stack and architecture decisions.

- `apps/api`: HTTP routing, controllers, middleware, configuration, and composition root.
- `apps/web`: React UI, Axios API client, TanStack Query, routing, forms and presentation. Never import server-only packages into the browser.
- `packages/contracts`: shared Zod schemas, DTOs and public types; no database, Express or secret dependencies.
- `packages/services`: feature-specific business logic, service interfaces and repository ports; no concrete Prisma repositories or Express dependencies.
- `packages/repositories`: concrete persistence implementations of service-owned ports, database queries and atomic persistence operations.
- `packages/db`: Prisma schema, migrations, client and seed tooling.

### `apps/api` folder structure

Organize `apps/api` using the modular layout below (do not add placeholder files for unimplemented modules until their OpenSpec task begins):

```text
apps/api/
├── src/
│   ├── modules/
│   │   ├── auth/                # <feature>.{controller,routes,module}.ts + feature adapters (passwords, tokens)
│   │   ├── operations/          # health and readiness probes
│   │   └── <future-feature>/    # e.g., events/, bookings/ when implemented
│   ├── middlewares/             # auth, authorize, validate, csrf, not-found, error middlewares
│   ├── config/                  # env.schema.ts, env.factory.ts, env.ts, admin.ts, database-target.ts, cors.ts, cookie.ts
│   ├── common/                  # errors/, utils/, types/ (shared HTTP error mapping, api-response, express.d.ts)
│   ├── routes/                  # index.ts mounting /api routes and terminal middlewares
│   ├── app.ts                   # createApp(...) Express factory
│   └── server.ts                # HTTP server startup, env loading, graceful shutdown (bundled to dist/index.js)
├── scripts/                     # CLI operator scripts (migrate.ts, seed-admin.ts)
└── tests/                       # unit/ and integration/ suites (keep all tests outside src/)
```

Apply vertical slices within each workspace (auth, events, bookings, etc.). Use explicit constructor-based dependency injection: controllers depend on service interfaces, services depend on repository interfaces, and the API composition root (`modules/<feature>/<feature>.module.ts`) constructs and wires concrete implementations. Avoid circular dependencies and unnecessary dependency injection frameworks. Use framework-independent domain types at service boundaries; do not expose Prisma models or sensitive fields as public DTOs.

Follow SOLID pragmatically: single responsibility, extension through meaningful abstractions, substitutable repository implementations, focused interfaces and dependency inversion. Do not create generic base repositories, speculative abstractions or pass-through layers merely to demonstrate a principle. Keep functions cohesive, names descriptive, errors explicit and comments focused on why, especially concurrency and security decisions. Avoid `any`, unsafe casts, duplicated validation rules and swallowed errors. Use consistent HTTP status codes and error responses; map domain errors at the HTTP boundary.

Use application-specific environment files, not per-library secrets. Validate backend environment variables with a pure `createEnv(input: NodeJS.ProcessEnv)` factory using Zod `safeParse`; separate runtime initialization from the testable factory. Load the correct environment before initialization. Inject validated configuration and database dependencies into libraries. Commit example env files only. Keep frontend configuration public and never expose server secrets. Ensure Prisma CLI and test commands explicitly use the intended database environment.

Do not introduce Redis, BullMQ, microservices, payment processing, numbered-seat inventory or cloud image uploads for this kata. Use category-based local visuals if needed. Keep the frontend responsive and accessible, with loading, error, empty and pending states.

## 3. OpenSpec workflow

- Use the installed OpenSpec workflow and its generated agent skills. Read the current proposal, specs, design and tasks before modifying implementation.
- Keep acceptance criteria observable and cover negative cases, authorization, time boundaries and concurrency where applicable. Record design trade-offs and scope decisions in OpenSpec rather than duplicating feature specifications here.
- Break work into small behavioral increments suitable for Red-Green-Refactor. Do not treat an apply command as permission to implement all tests and production code simultaneously.
- Update task status only after implementation and verification. Archive completed changes using the supported OpenSpec workflow after reviewing the artifacts and results. Do not silently change specs to match incorrect code.

## 4. Mandatory test-driven development

TDD starts with the environment validation factory after basic workspace and test infrastructure are ready. Scaffolding, dependency installation, and mechanical configuration do not require artificial TDD cycles. Test all meaningful application behavior, including validation, HTTP endpoints, authorization, business rules, persistence and user interactions.

For each small behavioral requirement:

1. **RED:** Write a meaningful failing test before implementing the behavior. Run it and inspect the failure. It must fail for the intended behavioral reason, not a broken import, missing dependency, invalid configuration or unavailable database. Use minimal compilable scaffolding where necessary. Stage the relevant changes and create the RED commit before implementing the behavior.
2. **GREEN:** Implement the minimum correct behavior required by the test. Run the new test and relevant regression tests. Commit only after they pass.
3. **REFACTOR:** Improve structure, naming or duplication without changing behavior. Rerun relevant tests and commit if a meaningful refactor was made. If none is needed, move on; never manufacture a refactor.

Do not write all tests upfront, generate implementation and tests together for the same cycle, weaken valid assertions to obtain a pass, skip failing tests, fabricate test results or reconstruct TDD history after implementation. A genuine RED commit may temporarily fail CI; do not bypass final CI checks to conceal it. Regression fixes also start with a failing test when practical.

The agent is authorized to run tests, implement approved OpenSpec tasks, refactor, generate commit messages and create local commits autonomously without asking after every phase. Stop for material scope, architecture, security or data-loss decisions, unexpected user changes that conflict with the task, or blockers that cannot be resolved safely. Report actual results and commit hashes at feature checkpoints.

## 5. Testing strategy

Use a flexible testing pyramid: approximately 50% unit, 40% integration and 10% E2E tests by count. These are planning heuristics, not quotas. Prefer meaningful behavioral assertions over arbitrary ratios or coverage gaming.

| Level       | Tools                                | Scope                                                                                                                                           |
| ----------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest                               | Contracts, pure configuration, services and isolated business behavior; inject fake or mocked repository ports and other external dependencies. |
| Integration | Vitest + Supertest + real PostgreSQL | Concrete repositories, database constraints, migrations, transactions, authentication, authorization and REST endpoints.                        |
| Component   | Vitest + React Testing Library       | User-visible forms, states and interactions; mock network boundaries where appropriate.                                                         |
| E2E         | Playwright                           | Critical browser journeys against the real API and isolated test database.                                                                      |
| Coverage    | Vitest V8                            | Meaningful line, branch and function coverage.                                                                                                  |

- Keep all current and future tests outside `src/`. Each app and shared package owns its `tests/` directory. Place `*.test.ts` files in `tests/unit/` or `tests/integration/` and web component tests in `apps/web/tests/component/` (`*.test.ts` or `*.test.tsx`).
- Keep cross-application Playwright journeys in the repository's `tests/e2e/` as `*.spec.ts`. Organize each suite by feature as needed and keep fixtures and helpers in the corresponding test tree.
- Unit tests must not require a database or external network. Mock interfaces rather than Prisma internals; do not mirror the production algorithm in a fake and mistake it for proof of correctness.
- Backend integration tests must use actual PostgreSQL
  and the real Prisma implementation. Verify persisted state as well as HTTP responses, especially after rejected operations and rollbacks. Do not mock database operations in these tests.
  - Frontend integration tests may mock HTTP boundaries
  using MSW.
- Use a dedicated test database with the same migrations as development. Guard destructive cleanup against non-test databases. Isolate test data and parallel workers; use deterministic fixtures, independent connections and controlled synchronization for concurrency tests. Do not rely solely on `Promise.all()` or arbitrary sleeps to prove contention.
- Control time for unit tests and use deterministic event dates in integration tests. Test exact event-start boundaries, not only clearly past/future dates.
- Aim for backend line/function coverage of 90%+ and branch coverage of 85%+, and cover every explicit business rule. These are internal targets, not Incubyte thresholds. Report actual results and gaps honestly.
- Prioritize backend unit and integration tests if time is limited; retain a small E2E suite for registration/login, booking/cancellation and admin operations where feasible.


### Test Execution and Resource Optimization

Minimize redundant test execution and AI resource consumption without compromising genuine TDD, regression safety, or assessment requirements.

- **RED:** Run only the newly added tests and verify that they fail for the intended behavioral reason.
- **GREEN:** Run the newly added tests and relevant regression tests.
- **REFACTOR:** Run tests covering the affected behavior and modules.
- **Feature verification:** Run only the relevant unit, integration, and component tests for the current OpenSpec change, including affected dependent modules.
- **Backend completion:** Run the complete backend test suite after completing `implement-booking-management` (Change 09).
- **Frontend completion:** Run the complete frontend test suite after completing `build-web-booking-and-administration` (Change 11).
- **Final verification:** Run the complete project test suite, Playwright E2E tests, comprehensive coverage reporting, lint, type-check, and production build during `verify-and-prepare-assessment` (Change 12).

Additional execution rules:

- Do not repeatedly execute the entire monorepo test suite during individual TDD cycles.
- Use workspace-specific and test-file-specific filters wherever possible.
- Do not regenerate comprehensive coverage reports after every behavioral increment.
- Defer the full browser E2E suite until final verification. Run targeted E2E smoke tests earlier when necessary to validate critical cross-layer functionality.
- Never defer critical database integration, transaction, concurrency, authentication, authorization, or business-rule tests.
- Run broader regression tests when modifying shared contracts, database schemas, authentication infrastructure, or cross-cutting functionality.
- Reuse initialized test infrastructure where safe, while maintaining database isolation and deterministic test execution.
- Keep test output concise while preserving actual failures, diagnostics, and test summaries.
- Do not rerun an unchanged passing test suite solely to repeat verification without a meaningful reason.
- Never weaken assertions, skip failing tests, fabricate results, or compromise test isolation to reduce execution time.

### Frontend Testing Strategy

- Follow Red-Green-Refactor TDD for meaningful frontend behavior, including forms, validation, authentication, authorization, filtering, booking and administration.
- Prioritize Vitest and React Testing Library component and integration tests over isolated tests of implementation details.
- Test user-visible behavior using accessible queries and realistic user interactions.
- Mock HTTP boundaries using MSW where appropriate. Do not mock Axios or TanStack Query internals unnecessarily.
- Use isolated QueryClient instances and deterministic network responses in tests.
- Cover successful, loading, empty, pending, error and unauthorized states where applicable.
- Verify protected routes, role-based UI rendering, form validation, booking restrictions, cancellation eligibility and API error handling.
- Test authentication refresh behavior, concurrent refresh requests and bounded retry handling.
- Do not write redundant tests for purely presentational components, static markup, styling or third-party library behavior.
- Do not duplicate backend business-rule tests in the frontend. Verify that the UI correctly reflects backend responses and prevents invalid user interactions.
- Visual styling, typography, spacing and responsive layout adjustments do not require artificial TDD cycles. Verify them through browser inspection.
- Reserve Playwright E2E tests for critical cross-application user journeys during final verification.
- Run targeted frontend tests during individual TDD cycles and the complete frontend test suite after Change 11.

## 6. Database and booking integrity

The detailed schema and concurrency design belong in OpenSpec. The agreed model uses users, sessions, events and bookings; general-admission inventory uses counts rather than individual seat records.

- Enforce data integrity with database unique constraints, foreign keys and SQL CHECK constraints as appropriate. Keep event codes unique on creation and update. Validate positive integral ticket and add-seat quantities, nonnegative prices and valid inventory bounds.
- Never implement booking as an unprotected read-check-write sequence. Use an atomic conditional decrement within a Prisma transaction, with booking creation in that same transaction. A failed booking must leave inventory unchanged. PostgreSQL row locks are sufficient for this scope; do not hold locks while a user selects tickets or while waiting for external work.
- Preserve a consistent booking-time price snapshot using decimal monetary values. Do not recalculate historical totals from the current event price.
- Cancellation must be owner-only, before event start, and transition from confirmed to cancelled exactly once. Restore inventory in the same transaction. Ensure event-start validation remains correct after lock waits and concurrent event changes; validate against a fresh authoritative time at the appropriate locked operation, not a stale application timestamp alone.
- Handle simultaneous booking, cancellation, add-seat operations and admin mutations without overbooking, lost updates or duplicate seat restoration. Use consistent lock ordering where multiple rows must be locked, short transactions, and bounded retries for retryable transaction conflicts where required.
- Keep the invariant `seatsAvailable = totalSeats - confirmedTicketCount`. Do not allow generic event updates to overwrite inventory inconsistently. Preserve booking history; follow the OpenSpec restricted soft-deletion policy and coordinate it with booking transactions.
- Use per-user idempotency keys for booking retries, enforcing uniqueness atomically and distinguishing repeated identical requests from conflicting payloads. Frontend button disabling is not a concurrency guarantee.
- Test insufficient seats, invalid quantities, exact capacity, past events, rollback, competing bookings, concurrent cancellation, duplicate idempotency keys, price changes and concurrent inventory updates against real PostgreSQL.

## 7. Security and authentication

- Use JWT access tokens and rotated refresh tokens in HTTP-only cookies; persist only refresh-token hashes in sessions. Keep token lifetimes and exact session policies in OpenSpec. Never store raw refresh tokens or passwords in the database, or tokens in browser local/session storage.
- Hash passwords with bcrypt. Verify JWT signatures and expiration, enforce role-based access and resource ownership on the server. Public registration must not permit self-assigned admin roles; provision admins through the agreed seed mechanism.
- Use appropriate Secure, SameSite and Path cookie attributes, explicit credentialed CORS and CSRF protection for state-changing requests. Use Axios `withCredentials: true`; coordinate deployment origins with the cookie policy.
- Rotate refresh tokens atomically and reject expired, revoked or already rotated tokens. Use a single-flight refresh mechanism in the frontend and avoid infinite interceptor retries. Logout revokes the session and clears cookies. Do not claim immediate revocation of already issued stateless access tokens unless the implementation actually checks session validity.
- Validate untrusted inputs with Zod. Never trust frontend authorization, inventory, price or user identity. Derive ownership from authenticated server context. Do not leak secrets, password hashes, token hashes or internal stack traces in responses, logs or committed files.

## 8. Git and commit workflow

Use Conventional Commits: `type(scope): description`. Typical types: `test`, `feat`, `refactor`, `fix`, `chore`, `docs`, `ci`, `build`, `style`. Typical scopes: `workspace`, `db`, `contracts`, `env`, `auth`, `events`, `bookings`, `api`, `web`, `test`, `spec`, `deps`.

- Inspect `git status`, diffs and staged changes before each commit. Stage only task-related files. Preserve unrelated user changes; do not commit credentials or generated build artifacts. Intentional assessment deliverables such as sanitized test reports and AI histories are exceptions where required.
- Create small, descriptive local commits at each verified TDD phase. Do not combine RED and GREEN, squash TDD history, amend past commits, force-push, backdate or fabricate history. Do not push to a remote without explicit authorization.
- Every AI-assisted commit, including planning, setup, debugging, tests, documentation and configuration, must describe actual AI assistance and include the appropriate co-author trailer after two empty lines. Include every AI tool that materially contributed. Use the assessment's prescribed email convention.
- Preserve the required blank lines in the final commit message (use `git commit --cleanup=verbatim -F <message-file>` if needed, with a temporary message file outside the repository). Verify the resulting message with `git log -1 --format=%B`. Do not reuse example claims unless the work and test results actually occurred.
- The agent may commit autonomously as authorized above; if a commit fails, report or resolve the actual blocker without bypassing safeguards.


### Commit message examples

RED:

```text
test(auth): Reject duplicate registration email

Used OpenAI Codex CLI to write a test for duplicate email rejection.
Ran the test and verified that it fails for the expected reason.


Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>
```

GREEN:

```text
feat(auth): Enforce unique registration email

Used OpenAI Codex CLI to implement duplicate email handling.
Ran the registration tests and verified that they pass.


Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>
```

REFACTOR:

```text
refactor(auth): Simplify registration error mapping

Used OpenAI Codex CLI to remove duplicated error mapping.
Reran the registration tests and verified that they continue to pass.


Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>
```

Infrastructure or documentation (multiple contributing tools):

```text
chore(test): Configure Vitest and Supertest

Used ChatGPT to plan the testing strategy and OpenAI Codex CLI
to configure the backend test infrastructure.


Co-authored-by: ChatGPT <AI@users.noreply.github.com>
Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>
```

## 9. AI usage and assessment transparency

- Preserve every AI session used on this assessment in the root `prompts/` directory exactly as exported or saved by the tool, or include public share links. Include ChatGPT planning conversations, Codex CLI sessions and any other tools used. Do not summarize, edit or convert histories. Only redact credentials, personal information and local file paths as explicitly allowed by the assessment.
- If a tool cannot export or store history, preserve a complete copy of each conversation in a file named for the tool. Do not invent missing history, claim that a session was exported without verification, or include private tokens in public share links. Inspect the available export mechanism and report missing sessions for the user to supply.
- Preserve histories at suitable checkpoints and include the final completed sessions before submission. If the active session cannot be exported in full yet, flag it as pending for the user rather than claiming completeness.
- Maintain a detailed README section titled exactly `My AI Usage`, identifying tools, concrete ways they were used and the user's reflection on AI's impact. Ask the user to verify or supply their own reflection; do not fabricate personal experiences or claim manual work that was AI-assisted.
- The user retains ownership of requirements, design decisions and review of critical logic. AI may execute repetitive development steps but must make actual commands, failures, changes and unresolved risks visible at feature checkpoints.

## 10. Definition of done

A feature is done only when:

- Relevant OpenSpec acceptance criteria are satisfied and actual task status is updated.
- Applicable RED and GREEN commits exist in genuine order; meaningful refactors are verified and committed separately.
- Relevant unit/integration/component tests pass, with real database verification for persistence and concurrency behavior.
- Relevant lint, formatting, type-check and build checks pass; no known regressions or secret exposure remain. Report any unrun or failed checks explicitly rather than marking the feature complete.
- Git commits are accurately described, AI-attributed where applicable, and unrelated work is untouched.

Before final submission:

- Verify all required REST endpoints and SPA functionality, including search, admin event management, adding seats, booking and cancellation.
- Run the applicable full test suite, coverage, lint, type-check and build; configure GitHub Actions for automated checks. Deployment is optional and must not compromise correctness or assessment completion.
- Provide a comprehensive README with project overview, prerequisites, exact local setup/run commands for backend and frontend, database migrations/seed instructions, test commands, screenshots, and `My AI Usage`.
- Include an actual test report showing executed results and disclose coverage limitations or omitted tests. Preserve complete permitted AI histories in `prompts/`.
- Ensure the submission repository is fresh, all required work is committed, and no credentials or prohibited copied code are present. Submit a public GitHub repository link or, if the user selects a private submission, create and verify a Git bundle as instructed by the assessment. Do not publish or upload without authorization.

### Class-Based Architecture

- Implement controllers, services, and repositories as TypeScript classes.
- Define explicit interfaces for services and repositories.
- Use constructor-based dependency injection with `private readonly` dependencies.
- Controllers must depend on service interfaces.
- Services must depend on repository interfaces.
- Concrete implementations must use the `implements` keyword.
- Instantiate and wire concrete dependencies in the API composition root.
- Do not instantiate dependencies inside controllers or services.
- Prefer composition over inheritance.
- Avoid static methods for business logic that requires dependency injection.
- Keep middleware, utility functions, Zod schemas, factories, and route definitions functional where appropriate.
- Do not introduce unnecessary base classes or dependency injection frameworks.

### UI
- All frontend implementations must follow `apps/web/DESIGN.md`
  as the authoritative visual design reference. Maintain consistent
  design tokens, typography, spacing, and component styling.
