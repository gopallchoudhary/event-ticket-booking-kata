# Proposal

## Why

The API can start, but its empty router cannot tell operators whether requests can reach a migrated database. Compose currently proves only database identity. Before feature work, we need a repeatable schema and evidence that PostgreSQL rejects invalid writes and that tests cannot clean up development data.

## What Changes

- Preserve startup without database credentials. Add public JSON liveness and readiness routes, safe API error responses and a documented HTTP contract.
- Introduce the four agreed PostgreSQL tables through reviewed Prisma migrations. Enforce normalized uniqueness, relational integrity, inventory bounds, exact prices and booking consistency.
- Resolve database settings explicitly for the API, migrations and tests. Apply the same migration history to separate targets and restrict fixture deletion to verified test data.
- Require real PostgreSQL and Supertest integration checks in CI alongside the existing independent unit checks.

## Capabilities

### New Capabilities

- `api-operations` — Public health probes, readiness failure and recovery, and consistent API error responses.
- `ticketing-data` — Persistent user, session, event and booking records with database-enforced constraints.

### Modified Capabilities

- `api-environment` — Add isolated database input selection without changing the pure port and mode result.
- `development-workspace` — Add repeatable migration, client generation and guarded test fixture handling.
- `delivery-verification` — Activate required integration checks against a freshly migrated test database.

## Impact

**Dependencies.** Builds on ENV-01 through ENV-06, WS-02/03 and VERIFY-03 through VERIFY-06. The API owns configuration, HTTP and composition. The database package owns Prisma and migrations. Root scripts, CI, API examples, tests and setup documentation change. The web app remains independent of server dependencies.

**Assessment boundary.** Persistent event and booking data, unique identifiers, accurate inventory and genuine test-first evidence support the kata. The probes, normalized matching, two-digit price policy, test safeguards and CI sequencing are project decisions.

**Exclusions.** No auth endpoints, credential issuance, accounts or seeds, admin operations, event management, booking or cancellation logic, UI, deployment or new infrastructure. The feature changes own authorization, atomic inventory transactions and concurrent retry semantics.

**Risks.** Avoid leaking credentials, migrating an unintended database, silently rounding money or returning a healthy readiness response for an empty schema. The design defines checks for each. No outstanding scope decision blocks implementation.
