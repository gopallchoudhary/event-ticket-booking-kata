# Spec Delta

## MODIFIED Requirements

### Requirement: VERIFY-07 Migrated integration checks

Starting with the first integration test, push and pull request checks SHALL run the integration suite against an isolated PostgreSQL target after verifying its identity and applying all committed migrations. The suite MUST run on each revision, independently of database-free unit verification.

#### Scenario: Verify a fresh target

- **GIVEN** a fresh CI runner with no developer settings
- **WHEN** verification succeeds
- **THEN** unit coverage and component checks run before database setup and integration results separately identify the executed database and API checks
- **AND** browser E2E checks remain runnable against isolated test storage and built or previewed applications

#### Scenario: Fail a broken revision

- **GIVEN** a revision with a wrong target, failed migration, empty integration suite or failing integration assertion
- **WHEN** verification reaches that condition
- **THEN** the revision fails without bypassing errors, reusing a cached success or reporting missing checks as passed

## ADDED Requirements

### Requirement: VERIFY-08 Frontend component and browser suites

Component tests SHALL verify browser UI forms, route guards, and Axios/cross-tab coordination in `jsdom` via `pnpm test:component` without database dependencies, and end-to-end Playwright journeys SHALL verify real sign-up, login, session persistence/refresh, and logout against isolated test storage via `pnpm test:e2e`.

#### Scenario: Run component and E2E suites independently

- **GIVEN** active React Testing Library component tests and Playwright browser tests
- **WHEN** `pnpm test:component` or `pnpm test:e2e` runs
- **THEN** `pnpm test:component` executes without database access and exits nonzero on failure or empty discovery, and `pnpm test:e2e` exercises the real API and SPA against `tickets_test`
