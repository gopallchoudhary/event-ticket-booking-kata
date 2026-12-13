# Design

## Context

See the proposal for motivation and EVT-01, EVT-09 through EVT-11 for acceptance criteria. The existing router validates `/:id` as a UUID. The catalog already passes parsed filters through `EventController.list` and `EventsManagement.list` to `PrismaEvents.list`. The current query searches three fields with `q` and handles date bounds, category, visibility and ordering.

## Goals / Non-Goals

**Goals**

Keep a single query and public response for both paths. Preserve exact prices and isolate filter validation from persistence.

**Non-Goals**

No new search service, write permissions, session checks, booking joins, client code, pagination or data migration.

## Decisions

### Route both paths through the existing list handler

In `apps/api/src/modules/events/event.routes.ts` register both paths before `/:id` in the configured and missing-controller branches. Share `validateQuery(eventListQuery, ...)` and `controller.list` when available. A redirect adds a round trip and independent handlers could drift. Keep the public read routes ahead of the mutation guards. Preserve the public DTO envelope and sanitized storage errors. The static path reserves `search`, which cannot represent a valid UUID.

### Normalize once at the HTTP boundary

Extend the strict `eventListQuery` in `packages/contracts/src/events.ts`. Reuse the name and venue validators and the existing price normalization on string query inputs. Blank field-specific filters are errors because they represent explicit constraints. Keep the legacy blank `q` behaviour. Preserve offset-aware date parsing and millisecond comparison. Reject arrays and unknown keys through the existing validation middleware.

Compare normalized price bounds using integer cents derived directly from decimal digits with `BigInt`, or equivalently compare equal-scale digits by length then lexical order. Prefer integer cents for clarity. Keep canonical strings at package boundaries so no floating-point conversion or non-JSON values reach consumers. Vitest contract tests cover validation and numeric order, including adjacent cents beyond safe integer precision.

### Extend the service-owned filter and existing read query

Extend `EventFilter` in `packages/services/src/events.ts` with four optional strings. Preserve `EventController → EventService → EventRepository` constructor injection and the existing composition root. The service already forwards filters, so a second service method would duplicate its behaviour. Retain regression coverage using a fake repository.

In `packages/repositories/src/events.ts` bind the new filters as parameters in the existing tagged query. Reuse `escapeLike` for literal `!`, `%` and `_` with `ILIKE`. Keep the three `q` alternatives grouped together and intersect them with independent name, venue, category, date and price predicates. Cast bound price parameters to PostgreSQL `numeric` and compare directly with `events.ticketPrice` before formatting. Filtering in application memory would load unrelated events and risk different matching rules.

### Preserve read consistency and inventory

One ordinary SELECT reads committed event data in a statement snapshot. A concurrent admin update can become visible on a subsequent request. Keep the database time cutoff, soft-delete exclusion and ascending time/UUID ordering. No row locks, reservation, explicit transaction, lock ordering or write retry is needed. Keep the existing `active_events` partial index and monetary constraints. No relationship to bookings or user ownership is needed to search.

Use independent PostgreSQL connections to verify that search completes while another transaction holds a row lock, sees the committed version and leaves inventory unchanged. Use an explicit lock-acquired signal, a bounded failure deadline and guaranteed cleanup. Exercise matching through real repository tests and both public URLs through Supertest, including absent auth settings, empty lists, malformed filters and detail routing.

## Risks / Trade-offs

- Route shadowing → cover static search, valid UUID and malformed ID in one HTTP regression.
- Substring scans on larger catalogs → measure real plans before adding indexes or external infrastructure. Current results remain unpaginated.
- Different results across two reads near event start → compare paths using stable fixtures away from the cutoff. Verify inclusive date bounds with equal instants in different offsets.
- Documentation drift → reuse OpenAPI query parameters and responses across both paths, including URL encoding of literal percent signs and positive timezone offsets.

## Migration Plan

Release the API and shared packages together before clients start sending new filters. Smoke-test both reads and UUID lookup. Roll back clients to existing catalog parameters before reverting the API. No persisted data changes are involved.
