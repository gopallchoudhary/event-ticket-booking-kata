# api-environment Specification

## Purpose

Give API operators a predictable way to select runtime settings and detect invalid configuration before the application accepts traffic.

## Requirements

### Requirement: ENV-01 Valid port

The API SHALL default an absent `PORT` to 8000. A supplied value MUST consist entirely of one or more ASCII decimal digits and represent an integer from 1 through 65535 inclusive. The resulting port SHALL be numeric.

#### Scenario: Use the default

- **GIVEN** no port is supplied
- **WHEN** the settings are validated
- **THEN** the port is the number 8000

#### Scenario: Accept both bounds and leading zeros

- **GIVEN** the inputs `1`, `00080` and `65535`
- **WHEN** each is validated as a port
- **THEN** the results are respectively 1, 80 and 65535

#### Scenario: Reject values outside the range

- **GIVEN** a port of `0`, `000`, `65536` or a larger integer
- **WHEN** the settings are validated
- **THEN** validation fails for `PORT` without substituting the default

#### Scenario: Reject nondecimal formats

- **GIVEN** an empty string, whitespace, a padded value, a sign, a fraction, `8e3`, `0x1F40`, non-ASCII digits or trailing text
- **WHEN** that value is supplied as the port
- **THEN** validation fails for `PORT` without returning settings

### Requirement: ENV-02 Runtime mode

The API SHALL accept exactly `development`, `test` and `production` as `NODE_ENV`. Only an absent value SHALL default to `development`.

#### Scenario: Resolve the mode

- **GIVEN** an absent mode or one of the three allowed strings
- **WHEN** the settings are validated
- **THEN** the result contains `development` for absence and otherwise preserves the supplied mode

#### Scenario: Reject an unsupported mode

- **GIVEN** an empty, padded, differently cased or unknown mode such as `staging`
- **WHEN** the API resolves its mode
- **THEN** it rejects `NODE_ENV` before reading any local settings

### Requirement: ENV-03 Isolated validation

The API configuration factory MUST validate only its explicit input, preserve that input and return only the validated port and mode. Importing the factory SHALL have no runtime initialization effects.

#### Scenario: Import without a usable environment

- **GIVEN** the process has an invalid port
- **WHEN** a caller imports the factory
- **THEN** import succeeds without reading settings files, validating process settings, creating the app or listening for requests

#### Scenario: Keep calls independent

- **GIVEN** distinct inputs with unrelated credentials and process settings that disagree with both
- **WHEN** the caller validates both inputs, attempts an invalid call and repeats the first call
- **THEN** each result contains only its own numeric `PORT` and resolved `NODE_ENV`
- **AND** neither input nor the process environment changes, even after a failed call

### Requirement: ENV-04 Mode-specific sources

Startup SHALL select the mode from the process before consulting files. The API SHALL consult only `apps/api/.env` in development, only `apps/api/.env.test` in test mode and no file in production. A selected file is optional and supplies a port only when the process omits it. File entries cannot select or change the mode.

#### Scenario: Resolve local settings from the API package

- **GIVEN** different ports in both API files and unrelated root and web files, with no process port
- **WHEN** the API starts in development or test mode
- **THEN** it uses only the port in the corresponding API file regardless of the launch directory
- **AND** a file entry for `NODE_ENV` cannot redirect lookup or change the resolved mode

#### Scenario: Keep a missing test file isolated

- **GIVEN** test mode, no process port and a development port of 8123 with no test file
- **WHEN** the API resolves its settings
- **THEN** it uses 8000 without reading development settings

#### Scenario: Ignore local files in production

- **GIVEN** production mode, no process port and local files containing invalid ports
- **WHEN** the API resolves its settings
- **THEN** it uses 8000 without reading either file

### Requirement: ENV-05 Process precedence

The API SHALL give an explicitly supplied process `PORT` precedence over the file and default on all supported startup paths, including root development, package development and the built entry point.

#### Scenario: Override a file port

- **GIVEN** a file port of 8123 and a process port of 8124
- **WHEN** the API starts in development through each supported path
- **THEN** the resolved port is 8124 in each case

#### Scenario: Keep invalid overrides visible

- **GIVEN** a valid file port and an empty or malformed process port
- **WHEN** startup resolves the settings
- **THEN** it reports an invalid `PORT` without falling back to the file or default

### Requirement: ENV-06 Startup validation and diagnostics

The API MUST validate configuration before creating the application or listener. Invalid settings or a failed read of a present selected file MUST stop startup with a nonzero API process exit and a diagnostic identifying the field or source without exposing raw inputs, credentials or a stack trace.

#### Scenario: Start from a clean checkout

- **GIVEN** no application environment files, no process port or mode, and port 8000 available
- **WHEN** the API starts
- **THEN** the application starts once in development and listens on 8000 without database or authentication settings

#### Scenario: Fail before initialization

- **GIVEN** an invalid port or mode and unrelated sensitive inputs
- **WHEN** the API starts
- **THEN** the process exits unsuccessfully and identifies the invalid field without exposing the supplied values or stack trace
- **AND** no application is created, no listener is attempted and no readiness message is emitted

#### Scenario: Surface a file access failure

- **GIVEN** the selected API file exists but cannot be read
- **WHEN** startup attempts to read it
- **THEN** the API reports the affected source and exits unsuccessfully without exposing file contents, creating the application or starting a listener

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

### Requirement: ENV-08 Authentication settings

The API SHALL resolve JWT_ACCESS_SECRET and WEB_ORIGIN together from the selected API file in development or test and only from the process in production. Both absent disables authentication. Partial or malformed settings MUST fail privately before initialization. The validated port and mode result and public probe semantics MUST remain unchanged.

#### Scenario: Disabled authentication

- **GIVEN** both keys are omitted, including a clean checkout
- **WHEN** the API starts and callers address the five known authentication operations
- **THEN** each returns 503 AUTH_UNAVAILABLE with no credentials or writes
- **AND** health returns 200 and readiness depends solely on database availability

#### Scenario: Isolate sources

- **GIVEN** different valid settings in each API file and the process
- **WHEN** the API runs in each supported mode
- **THEN** only the selected source determines which origin is allowed and which key verifies access tokens
- **AND** local modes never fill a missing setting from the process or another file

#### Scenario: Reject invalid settings

- **GIVEN** a single configured key, an explicit blank, a signing key other than 64 hexadecimal digits, or an invalid origin
- **WHEN** the API launches
- **THEN** it exits nonzero before constructing the app and identifies the invalid or missing field without exposing any values
- **AND** wildcard origins, lists, credentials, non-origin URL components and production HTTP are rejected

#### Scenario: Enable authentication separately from storage

- **GIVEN** a 64-hex-digit signing secret and one HTTPS origin or a local development or test HTTP loopback origin
- **WHEN** the API starts without database credentials
- **THEN** valid authentication requests receive 503 AUTH_UNAVAILABLE, health returns 200 and readiness returns 503
- **AND** no secret reaches the browser environment or the public port and mode result
