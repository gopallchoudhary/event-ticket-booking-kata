# Proposal

## Why

The API reads the environment during import, accepts ports above 65535 and creates the Express app before startup can handle configuration errors. The first application tests should demonstrate a real validation failure and give developers the same predictable startup behavior from the workspace and the API package.

## What Changes

- Give the API a pure configuration factory. Validate before creating the application or opening a listener. Identify invalid settings without printing their values.
- **BREAKING** Accept only ASCII decimal digits for `PORT`, including leading zeros, with a numeric value from 1 through 65535. Keep the default of 8000 when absent. Previously accepted forms such as `8e3` and `0x1F40` will fail.
- **BREAKING** Validate the launcher's `NODE_ENV` as exactly `development`, `test` or `production`. Default to development when absent. Unsupported values now prevent startup.
- Read optional API settings from `apps/api/.env` in development and `apps/api/.env.test` in test mode. Production uses process settings alone. Explicit process values take precedence.
- Activate required backend unit checks and V8 coverage in CI with the first genuine RED commit. Keep suites without tests visibly pending.

## Capabilities

### New Capabilities

- `api-environment` — Validated API settings, isolated input sources and startup behavior on configuration failure.

### Modified Capabilities

- `delivery-verification` — Require the backend unit suite and fresh coverage in revision checks once application tests exist.

## Impact

**Scope and dependencies.** Build on the archived workspace foundation, including WS-03 and VERIFY-03 through VERIFY-05. The affected areas are `apps/api`, its development task in Turbo, the verification workflow and setup documentation. Reuse the installed tools. No new dependency, public endpoint or shared package change is needed.

**Assessment.** Genuine test-first commits and accurate test evidence support the assessment. Port syntax, mode selection, file precedence and the CI activation policy are project decisions.

**Boundaries.** Leave web configuration, authentication, CORS, database URLs, Prisma commands, migrations and Express routes to their owning changes. Keep Compose credentials separate from API settings. A clean checkout can still start without secrets or PostgreSQL.

**Compatibility.** A local file can now affect startup. Document the source order, the new validation failures and how to correct existing values without overwriting private files. The proposed defaults and source policy are recorded in the design for review.
