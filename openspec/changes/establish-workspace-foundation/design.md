# Design

## Context

At `7056610`, only the two apps and the shared lint and compiler configurations have manifests. The root build tracks Next.js output, the API alone overrides it, and each app lacks one root check. The installed compilers differ (7.0.2 and 6.0.3), both apps use Node 26 declarations, and the shared lint preset downgrades errors to warnings. The API already validates `PORT` at import time. There are no tracked test suites.

## Goals / Non-Goals

- Make the same checks reproducible on Windows and Linux from a clean checkout.
- Keep setup verifiable with no artificial application tests or irreversible database operations.
- Leave the existing API bootstrap, environment behavior, Vite UI and all business rules untouched. No production services, repository ports, locks, database tables or endpoints are needed here.

## Decisions

### 1. Keep one workspace graph (WS-01, VERIFY-01, VERIFY-02)

Keep the existing app names, Node 24, pinned pnpm 11.25.0, Turbo and the shared config packages. Register private `@repo/contracts`, `@repo/services`, `@repo/repositories` and `@repo/db` packages. Add workspace links only for real imports. Empty packages need manifests and configuration, with no placeholder exports or empty compiler projects that fail every build.

Preserve the intended import directions as source arrives. Web consumes public contracts. The API composes service classes and concrete repositories. Repositories implement ports owned by services and use db. Services stay independent of HTTP and persistence clients. Keep server-only declarations out of web and contracts.

Use one compatible TypeScript version after checking the installed tooling's peer ranges, Node 24 declarations for Node tooling, explicit strict settings and app-specific compiler targets. Keep browser and React lint rules scoped to web. Share the TypeScript-aware lint baseline without an error-to-warning override. Separate presets per runtime avoid a single configuration that permits browser globals on the server.

Retain `pnpm dev`, `pnpm lint`, `pnpm check-types`, `pnpm build` and `pnpm format`. Add read-only `pnpm format:check`. Ensure each applicable workspace implements the matching task. Use the installed Turbo guide for task dependencies, environment inputs and package overrides. Both builds produce `dist/**` relative to their packages. Keep dependency-aware hashing, declare public build inputs and avoid injecting API secrets into builds. Verify that a warm build restores both outputs in a disposable copy. A successful process exit alone could conceal an incomplete cache entry.

### 2. Isolate runs by suite (VERIFY-03, VERIFY-04)

Use a single root command per suite so an empty individual package cannot obscure a useful run or require a global empty-suite exemption.

| Root command            | Selection and runner                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:unit`        | Vitest in Node for colocated backend and contract unit tests. No application bootstrap or database setup.                                                                     |
| `pnpm test:integration` | Vitest for dedicated API and repository integration directories. Supertest targets an Express app in process. Reserve real persistence checks for the migrated test database. |
| `pnpm test:component`   | Vitest and React Testing Library for web component tests, with a DOM environment scoped to web.                                                                               |
| `pnpm test:e2e`         | Playwright with a dedicated browser test directory excluded from Vitest. Use only local test endpoints.                                                                       |
| `pnpm test:coverage`    | Vitest V8 for backend source with clean, separate reports for selected backend suites. Label unit-only results until integration coverage exists.                             |

Use workspace-local development dependencies and the root runner's compatible versions. The supporting packages proposed explicitly are the matching V8 provider, Supertest declarations, React Testing Library's DOM peer and `jsdom` for in-process DOM tests. This keeps component checks independent of a running browser. Install no additional application libraries.

Run these commands directly or through uncached tasks for stateful checks. Preserve nonzero exits for failed and empty runs. Prove discovery, runner separation, failure propagation and V8 output with temporary samples in a disposable copy. Keep those samples and reports out of the project, assessment counts and TDD history. No coverage target is claimed at setup.

### 3. Separate local database targets (WS-02, WS-03)

Use one Compose PostgreSQL service definition with two explicit project names, separate project-scoped volumes, distinct database names and distinct loopback ports. Document each invocation with the corresponding API `--env-file` and project name. Use one pinned PostgreSQL major for both targets and CI. Keep local credentials in the selected application file. Use target-specific settings so exported development values cannot supply the test connection. Fail on missing test settings without falling back to development.

Independent instances cost a second local process when both run, but let contributors stop tests without touching development data. Use a readiness probe followed by a connection that checks the actual database name. Do not print resolved secrets or remove volumes during verification. The later persistence change must separately guard destructive cleanup against the connected database identity and run identical migrations.

### 4. Protect evidence at source (WS-03, WS-04)

Ignore real application settings, coverage, browser output and build artifacts. Keep `apps/api/.env.example`, `apps/api/.env.test.example` and `apps/web/.env.example` trackable. Preserve any existing local files. Web examples contain public inputs only.

Exclude `prompts/**` from formatters and disable Git text conversion for that path with a repository attribute. This protects Markdown too, even on machines with automatic CRLF conversion. Use a disposable checkout and synthetic samples to compare original, index and checkout bytes. Never use a private transcript as a test fixture. The README documents native exports or permitted share links, authorized redactions and any pending sessions. A completed export and the user's reflection remain submission evidence.

### 5. Make CI describe its actual coverage (VERIFY-05)

Use GitHub Actions on pushes and pull requests with read-only repository permissions. Install the pinned toolchain with a frozen lockfile, run the same formatting, lint, type and build commands, then verify a disposable PostgreSQL test target with job-scoped settings. Keep setup and verification independent of developer files. No deployment or remote cache credentials are required.

At this checkpoint CI explicitly lists suites still awaiting tests. Enable each strict suite command with its first real test, starting with the environment RED commit, and enable backend coverage with the first backend suite. Never filter checks by commit message, suppress errors or count discovery as test success. A later successful revision provides its own result while the earlier failure remains visible. Until an authorized push, report local reproduction separately from hosted execution.

## Risks / Trade-offs

- **Toolchain drift** - Check peer compatibility and verify a frozen reinstall before accepting dependency changes. Preserve the existing build-script allowlist unless a specific dependency needs review.
- **Overlapping test patterns** - Verify each selection with distinct sample names and a failing sample isolated to one suite.
- **Misleading reports** - Generate fresh output, identify the revision and suite, and distinguish unavailable prerequisites from assertion failures.
- **Accidental data loss** - Use disposable infrastructure for negative checks. Stop only the selected project and retain volumes.

## Migration Plan

Introduce protection rules and manifests first, then shared checks, test runners, Compose, CI and documentation. Validate from a clean copy using the documented commands. There is no schema migration. To roll back, revert the affected setup commits with their matching lockfile and stop the selected test project without deleting data. Preserve local settings and exported histories.
