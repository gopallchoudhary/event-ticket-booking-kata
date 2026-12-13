# Spec Delta

## ADDED Requirements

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
