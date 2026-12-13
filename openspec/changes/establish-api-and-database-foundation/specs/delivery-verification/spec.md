# Spec Delta

## ADDED Requirements

### Requirement: VERIFY-07 Migrated integration checks

Starting with the first integration test, push and pull request checks SHALL run the integration suite against an isolated PostgreSQL target after verifying its identity and applying all committed migrations. The suite MUST run on each revision, independently of database-free unit verification.

#### Scenario: Verify a fresh target

- **GIVEN** a fresh CI runner with no developer settings
- **WHEN** verification succeeds
- **THEN** unit coverage runs before database setup and integration results separately identify the executed database and API checks
- **AND** component and browser suites remain pending until their first tests

#### Scenario: Fail a broken revision

- **GIVEN** a revision with a wrong target, failed migration, empty integration suite or failing integration assertion
- **WHEN** verification reaches that condition
- **THEN** the revision fails without bypassing errors, reusing a cached success or reporting missing checks as passed
