# Spec Delta

## MODIFIED Requirements

### Requirement: EVT-01 Public active event catalog

`GET /api/events` and `GET /api/events/search` SHALL share a public, read-only contract without inventory locks. Both MUST return the same ordered public events for the same filters and catalog state. By default only non-deleted events with a start strictly after the current time qualify, including sold-out events. `includePast=true` removes only the time cutoff. Malformed filters MUST return `400 VALIDATION_ERROR`.

#### Scenario: Filter upcoming active events

- **GIVEN** active upcoming events, an active past event, and a soft-deleted event
- **WHEN** an anonymous caller requests `GET /api/events` filtered by `category` and case-insensitive search `q`
- **THEN** `200` returns only matching non-deleted upcoming events ordered deterministically by event start time and identifier with zero database row locks acquired

#### Scenario: Include past events explicitly and reject bad queries

- **GIVEN** active past and upcoming events
- **WHEN** a caller passes `includePast=true`, or passes an unknown category, reversed date bounds, or unknown query parameter
- **THEN** `includePast=true` returns matching active past and upcoming events, while invalid query inputs return `400 VALIDATION_ERROR`

#### Scenario: Browse anonymously on both paths

- **GIVEN** available storage, no auth configuration, two upcoming events at the same instant including one sold out, one later event, a started event and a deleted event
- **WHEN** a visitor requests each path without filters
- **THEN** each returns `200` and the same `{ "events": [...] }` public list ordered by ascending `dateTime` then ascending `id`, with only the three upcoming non-deleted events and unchanged inventory

#### Scenario: Preserve event detail routing and availability errors

- **GIVEN** an active event and configured storage
- **WHEN** the caller requests `/api/events/search`, the event UUID path and a malformed ID path other than `search`
- **THEN** the first returns a list, the second a single event and the last `400 VALIDATION_ERROR`
- **AND** without storage, both catalog paths return `503 EVENTS_UNAVAILABLE` without internal details

## ADDED Requirements

### Requirement: EVT-09 Field-specific event matching

Both catalog paths SHALL match trimmed `name` and `venue` as case-insensitive literal substrings of their respective fields. The existing `q` MUST match a literal substring of any of name, venue or event code, ignoring case. All supplied filters MUST hold together, with `category` matching its uppercase enum value exactly.

#### Scenario: Distinguish name and venue from general search

- **GIVEN** three upcoming events containing “Jazz” exclusively in their name, venue or event code respectively
- **WHEN** a visitor separately supplies `name= jAzZ `, `venue=JAZZ` or `q=jazz`
- **THEN** the first returns only the name match, the second only the venue match and the third all three

#### Scenario: Treat pattern characters literally

- **GIVEN** events named “100% Live” and “100X Live” at venues “A_B!” and “A1B!” respectively
- **WHEN** the visitor searches separately by name containing `%` and venue containing `_B!`
- **THEN** each search returns only the first event

### Requirement: EVT-10 Inclusive catalog ranges

Both paths SHALL filter event start instants by optional timezone-aware ISO `from` and `to` bounds and current unit prices by optional `minPrice` and `maxPrice`. Each bound MUST be inclusive and independent. Equal bounds MUST select exact matches. An empty intersection MUST return `200` with `{ "events": [] }`.

#### Scenario: Compare prices exactly across digit lengths and at zero

- **GIVEN** matching upcoming events priced `0.00`, `9.99`, `10.00` and `10.01`
- **WHEN** separate searches specify only `minPrice=10`, only `maxPrice=0` or both `minPrice=10.0` and `maxPrice=10.00`
- **THEN** the first includes just the two prices at or above ten, the second only the free event and the third only `10.00`

#### Scenario: Intersect text, category, time and price

- **GIVEN** an upcoming `CONCERT` called “Jazz Night” at “Civic Hall” with code `JN-7` at `18:00Z` priced `20.00`, and alternatives each failing one criterion
- **WHEN** a visitor supplies `q=JN-7`, `name=jazz`, `venue=hall`, `category=CONCERT`, `minPrice=15`, `maxPrice=20` and the same day's `from` and `to` at `18:00Z` and `19:00+01:00` as full timestamps
- **THEN** only that concert qualifies, including both time endpoints and the price ceiling
- **AND** changing the venue filter to an absent venue returns an empty list

### Requirement: EVT-11 Invalid search filters

Both paths MUST reject malformed, repeated or unknown parameters and reversed ranges with `400 VALIDATION_ERROR` and no changes to events or inventory. Trimmed `name` and `venue` MUST contain 1–160 and 1–200 Unicode code points respectively. Trimmed price bounds MUST use unsigned decimal digits without redundant leading zeros and at most two fractional digits, following the existing event price format.

#### Scenario: Reject invalid text and parameter shapes

- **GIVEN** available storage
- **WHEN** a request supplies a blank name or venue, a 161-character name, a 201-character venue, a NUL in either field, repeated `venue` parameters or an unknown key
- **THEN** each request fails validation without returning a partial list
- **AND** names of length 160 and venues of length 200 are accepted, while a blank `q` retains its existing omitted-filter behaviour

#### Scenario: Reject invalid ranges without rounding

- **GIVEN** available storage
- **WHEN** a price bound is blank, `-1`, `01`, `1.`, `1.005`, `1e2` or `NaN`, or the minimum is `10` and maximum `9.99`
- **THEN** each request returns `400 VALIDATION_ERROR`
- **AND** a timezone-free timestamp, reversed dates, `category=concert` or `includePast=yes` also fails validation
