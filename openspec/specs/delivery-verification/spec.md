# delivery-verification Specification

## Purpose

Give contributors and reviewers consistent evidence of which checks ran, whether the application builds are usable and which revision passed verification.

## Requirements

### Requirement: VERIFY-01 Root quality checks

Root commands SHALL check formatting without writing, lint both applications and type-check both applications in strict mode. Shared TypeScript source SHALL receive the same checks when present.

#### Scenario: Detect an error in either application

- **GIVEN** an isolated checkout with a lint violation in the API or a strict type error in the web application
- **WHEN** the corresponding root check runs
- **THEN** the command exits unsuccessfully and identifies the affected workspace and file

#### Scenario: Report formatting differences

- **GIVEN** a tracked source file that disagrees with the project's formatting rules
- **WHEN** the root formatting check runs
- **THEN** the command identifies the file and fails without changing its contents

### Requirement: VERIFY-02 Usable application builds

A successful root build SHALL provide the API start entry point and web entry page and assets on both fresh builds and cache hits.

#### Scenario: Restore both applications

- **GIVEN** a successful build with unchanged inputs and a disposable checkout missing the generated output directories
- **WHEN** the same build runs with its cache available
- **THEN** both applications' entry files and their referenced build assets are present again

### Requirement: VERIFY-03 Independent test selection

Contributors SHALL be able to select unit, integration, component and end-to-end suites independently. Unit tests MUST run without database credentials, running services or external network access.

#### Scenario: Run an isolated unit check

- **GIVEN** a discoverable unit check and a separate integration check with external services stopped
- **WHEN** a contributor selects the unit suite
- **THEN** only the unit check runs and its result determines the exit status

#### Scenario: Select a specialized suite

- **GIVEN** checks in each supported suite with the required local prerequisites available
- **WHEN** a contributor selects integration, component or end-to-end checks
- **THEN** only the selected suite runs
- **AND** integration and end-to-end runs execute again on repeated invocation even with unchanged source

### Requirement: VERIFY-04 Truthful test results

An explicit suite run MUST fail on any failed test or zero discovered tests. Backend coverage SHALL report measured line, branch and function results for the selected run.

#### Scenario: A requested suite is empty

- **GIVEN** no tests match the selected suite
- **WHEN** the suite is invoked explicitly
- **THEN** the command identifies the absence of tests and exits unsuccessfully without claiming passing tests or measured coverage

#### Scenario: A backend run records coverage

- **GIVEN** executable backend tests and an unrelated previous coverage report
- **WHEN** a fresh coverage run completes successfully
- **THEN** the report identifies the tested sources and measured line, branch and function coverage for the new run alone

### Requirement: VERIFY-05 Revision-specific continuous integration

Push and pull request checks SHALL use the documented frozen install and root verification commands. A failed required step MUST fail that revision regardless of its commit message.

#### Scenario: Validate the initial scaffold

- **GIVEN** the workspace contains no application test suites yet
- **WHEN** continuous integration verifies a pushed revision or pull request
- **THEN** it checks installation, formatting, lint, types, both builds and isolated test database readiness
- **AND** it distinguishes pending application suites from checks actually executed

#### Scenario: Preserve failure and recovery

- **GIVEN** an enabled check fails on one revision and the next revision corrects it
- **WHEN** both revisions are verified
- **THEN** the first run reports the failure and the subsequent run can pass independently
- **AND** no rule suppresses a check because the commit describes a RED phase

### Requirement: VERIFY-06 Backend unit checks in continuous integration

Starting with the first backend unit test, push and pull request verification MUST require the backend unit suite and fresh unit coverage. Reports SHALL distinguish unit coverage from results for suites that have yet to run.

#### Scenario: First application test fails

- **GIVEN** a revision containing a failing environment validation test
- **WHEN** revision checks reach the backend unit suite
- **THEN** the failed assertion fails the required check even for an intentional RED commit
- **AND** the workflow does not report a successful coverage run for the failed suite

#### Scenario: A corrected revision passes

- **GIVEN** a revision with passing backend unit tests and no other active application suites
- **WHEN** continuous integration verifies that revision
- **THEN** it runs the unit tests without requiring database credentials or a running database
- **AND** it reports fresh backend unit line, branch and function coverage for that revision
- **AND** it identifies integration, component and browser suites as pending

#### Scenario: Unit discovery regresses

- **GIVEN** the backend unit check has been activated and no unit tests are discovered
- **WHEN** the workflow runs the check
- **THEN** that revision fails without presenting stale results as current coverage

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

### Requirement: VERIFY-08 Frontend component and browser suites

Component tests SHALL verify browser UI forms, route guards, and Axios/cross-tab coordination in `jsdom` via `pnpm test:component` without database dependencies, and end-to-end Playwright journeys SHALL verify real sign-up, login, session persistence/refresh, and logout against isolated test storage via `pnpm test:e2e`.

#### Scenario: Run component and E2E suites independently

- **GIVEN** active React Testing Library component tests and Playwright browser tests
- **WHEN** `pnpm test:component` or `pnpm test:e2e` runs
- **THEN** `pnpm test:component` executes without database access and exits nonzero on failure or empty discovery, and `pnpm test:e2e` exercises the real API and SPA against `tickets_test`
