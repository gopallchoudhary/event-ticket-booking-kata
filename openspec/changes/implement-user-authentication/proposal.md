# Proposal

## Why

The API can report database availability but cannot identify the person making a request. Registration and login satisfy the assessment's first account requirements and give future event and booking routes a trusted identity and role.

## What Changes

- Implement the assessment's public registration and login endpoints. Register a USER, return their public profile and require a separate login. Enforce email uniqueness across case and surrounding spaces.
- Add the agreed session features. Login creates a device session. Current-user lookup checks it, refresh rotates credentials within a fixed seven-day window, and logout immediately invalidates that session for subsequent requests.
- Protect browser requests with HTTP-only cookies, credentialed CORS for one origin and CSRF checks. Provide reusable authorization checks and an explicit administrative seed command.
- Preserve startup and public probes when authentication is unconfigured. Reject incomplete settings and fail closed on unavailable storage.

## Capabilities

### New Capabilities

- `user-authentication` covers account creation, sign-in, session lifecycle, browser protections, role enforcement and administrator provisioning.

### Modified Capabilities

- `api-environment` gains a separate optional pair of authentication settings and rules for safe startup.

## Impact

The API owns HTTP behavior and composition. The contracts, services and repositories workspaces gain authentication features. The database workspace supplies seed tooling and the existing user and session schema. Reuse DATA-01/02, WS-05/06 and HTTP-01–03. No schema migration is expected. Add bcrypt, cookie-parser and a maintained JWT library, use existing CORS support, and update examples, OpenAPI and setup documentation during implementation.

Test first in small increments. The highest risks are privilege escalation, accidental credential disclosure, concurrent refreshes and authorization after logout. Session checks add a database read. A lost refresh response can require login again. No scope decision remains open.

React screens, Axios coordination, event and booking operations, password reset, email verification, external identity providers and deployment are outside this change. The design records the browser handoff.
