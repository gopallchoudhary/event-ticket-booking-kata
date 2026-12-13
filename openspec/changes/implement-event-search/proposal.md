# Proposal

## Why

A customer looking for a jazz concert at a specific venue within a budget cannot express that search with the current catalog. Its single text field also matches event codes, and the API interprets `/api/events/search` as a malformed event ID.

## What Changes

- Complete the assessment’s combined search by event name, venue, category, date range and ticket price range. Add `name`, `venue`, `minPrice` and `maxPrice` alongside the existing filters.
- Serve `GET /api/events/search` and `GET /api/events` under one public contract, as approved. Keep `q`, `includePast`, the current response shape and stable ordering as project compatibility decisions.
- Document literal case-insensitive matching, inclusive bounds, validation errors and empty results. Verify both paths with Supertest and isolated PostgreSQL.
- Leave UI controls, pagination, relevance ranking, inventory operations and new infrastructure outside this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `event-management` — extend EVT-01 to cover both catalog paths and specify field matching, price ranges and combined query validation.

## Impact

The change touches `apps/api`, `packages/contracts`, `packages/services`, `packages/repositories`, `docs/openapi.yaml` and the README. It relies on the existing event catalog and `ticketing-data` category, timestamp and exact monetary storage. No migration, authentication change or new dependency is needed.

The main risks are route precedence, unintended wildcard matches and rounding at price boundaries. The public access and route decisions are settled.
