# Spec Delta

## ADDED Requirements

### Requirement: ENV-07 Separate database configuration

The API SHALL resolve private database settings separately from the pure port and mode result. Development and test MUST use only their corresponding local database target and credential. Production MUST use only an explicitly supplied process connection URL. Missing database configuration SHALL leave liveness available and readiness unavailable.

#### Scenario: Keep a clean checkout usable

- **GIVEN** valid API settings with no configured database
- **WHEN** the API starts
- **THEN** it listens normally, has no database connection and reports unavailable readiness
- **AND** the pure environment result still contains only numeric `PORT` and resolved `NODE_ENV`

#### Scenario: Isolate local targets

- **GIVEN** distinct API files for development and test and an unrelated exported production URL
- **WHEN** the API resolves its local database for each mode
- **THEN** development selects only `tickets_dev` and test selects only `tickets_test` using the respective credentials
- **AND** a missing or blank test credential cannot select the development target

#### Scenario: Validate production input privately

- **GIVEN** production mode and local API files
- **WHEN** a valid PostgreSQL connection URL is supplied by the process
- **THEN** only the process URL is used and local files are ignored
- **AND** an explicitly malformed URL on a separate launch fails before initialization with a safe field diagnostic that omits the URL and credentials
