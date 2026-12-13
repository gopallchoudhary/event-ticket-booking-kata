# Spec Delta

## ADDED Requirements

### Requirement: WS-05 Reproducible database setup

The workspace SHALL provide separate, explicit development and test migration commands that apply the same committed migrations. Client generation and compilation MUST work without a live database or private credentials.

#### Scenario: Generate from a clean checkout

- **GIVEN** a frozen installation with no local API settings or running database
- **WHEN** a contributor generates the database client and runs the documented quality and build commands
- **THEN** the checks can resolve the client without a connection and no generated artifacts are tracked

#### Scenario: Repeat migration safely

- **GIVEN** isolated clean development and test targets
- **WHEN** the corresponding commands run, fixtures are inserted and both commands run again
- **THEN** the targets have matching successful migration histories, including checksums, constraints and indexes
- **AND** no migration runs twice or removes existing records

### Requirement: WS-06 Guard test database access

Test migrations and fixture writes MUST require a configured test target and a verified connection to the intended test database and role. Missing settings, identity mismatch or failed verification SHALL stop the operation before any mutation. Cleanup MUST be limited to records owned by the current run.

#### Scenario: Refuse unsafe targets

- **GIVEN** only development credentials, mismatched database or role, or an identity check that fails
- **WHEN** the test harness attempts migration, fixture setup or cleanup
- **THEN** it fails before issuing schema or data changes and the original records remain intact
- **AND** its diagnostic contains no credentials

#### Scenario: Isolate concurrent runs

- **GIVEN** a verified test database with records owned by two different runs and an unrelated sentinel
- **WHEN** the first run cleans up after success or a failed assertion
- **THEN** only the first run's fixtures are removed and the other records and migration history remain unchanged
