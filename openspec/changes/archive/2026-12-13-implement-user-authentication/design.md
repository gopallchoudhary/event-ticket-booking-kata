# Design

## Context

At e74d305 the Express factory mounts JSON parsing, two public probes, a fallback and a final error handler. The API launcher creates one optional Prisma client. The contracts workspace has only a manifest. The API already declares cors and Zod. The session table stores one unique refresh hash per row, a user foreign key, expiry and optional revocation. See [proposal](proposal.md), [authentication](specs/user-authentication/spec.md) and [configuration](specs/api-environment/spec.md).

## Goals / Non-Goals

Make identity reliable for subsequent feature controllers while keeping business rules independent of HTTP and Prisma. Keep public probes usable without keys. Restrict provisioning to an explicit local operator command. No generic permissions engine, token history table, frontend implementation, public admin endpoint or startup seed.

## Decisions

### Composition and contracts

- Export strict request schemas and a public user schema from packages/contracts. Keep the packet flat with exactly id (UUID), name, email and role. Explicitly project the four fields at the boundary. Never spread a persistence row into a response. Include contracts in the API bundle and check the built entry point. Today tsup bundles only services and repositories among internal packages.
- In packages/services define AuthService, UserRepository and SessionRepository interfaces plus narrow password and token ports. A class implementing AuthService orchestrates registration, login, session lookup, rotation and revocation. Use framework-independent principal and failure types. Keep password verification records internal. The only public registration role is USER.
- In packages/repositories implement the service ports with Prisma classes receiving the existing client. Keep transaction handles private. In apps/api compose the adapters, service and AuthController using private readonly constructor dependencies and explicit implements clauses. Use functional middleware for authentication, role checks, cookie handling and route registration. Preserve existing createApp callers and keep the launcher responsible for resource cleanup.
- Use bcrypt, cookie-parser and a maintained JWT implementation (proposed jsonwebtoken with explicit verification options), with Node crypto for random bytes and digesting. Keep these adapters server-side. Check installed versions, runtime packaging and any native build approvals before installation. Avoid custom JWT parsing.

### API behavior and order

| Method and path | Request | Success |
| --- | --- | --- |
| POST /api/auth/register | JSON name, email, password | 201 public user, no login |
| POST /api/auth/login | JSON email, password | 200 public user and cookie pair |
| GET /api/auth/me | Access cookie | 200 public user |
| POST /api/auth/refresh | Refresh cookie, no body needed | 200 public user and replacement pair |
| POST /api/auth/logout | Access or current refresh cookie, no body needed | 204 and cookie expiry |

Mount the five routes before the existing API fallback. Set no-store early on auth paths, including parser failures. Preserve HTTP-03 malformed JSON and unknown path behavior. Handle allowed preflights before authentication. With configuration absent, recognized operations return AUTH_UNAVAILABLE. Otherwise enforce write protections before credentials, validate input and then invoke services. Preserve the existing error envelope with fixed messages and the codes in AUTH-01–12. Map only known storage outages to 503. Unexpected failures use the safe 500 handler. Never log request bodies, raw errors containing sensitive inputs, Cookie or Set-Cookie. Disable verbose query logging.

Use Zod to trim names, validate email syntax and reject extra body fields. Count Unicode code points and use UTF-8 byte length for password limits. Preserve password bytes. Reject malformed Unicode and embedded NUL before hashing. Enforce the minimum at creation. For login avoid disclosing account existence through password policy. Compare even unknown users against a fixed valid dummy hash. Use async bcrypt with a proposed cost of 12 and measure on the target runner. See [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

### Configuration and browser boundary

Resolve a separate Zod-validated pair alongside loadRuntime. Keep createEnv unchanged. Local settings come from the same selected API file, production from the process. Document commented examples so a copied file remains usable. Generate the key from 32 random bytes encoded as hex and decode before use. Accept a single canonical origin including any non-default port, without credentials, path, query or fragment. Keep database tooling independent of auth configuration. Never pass the key through Vite.

Assume the web client and API share a site in production over HTTPS. Locally use the same host on different ports, for example localhost on 5173 and 8000. Derive cookie security from this explicit topology. Do not trust a caller's forwarded headers. Use host-only cookies with the paths in AUTH-05. The refresh path covers both refresh and logout. Clear using matching attributes. A deployment on unrelated sites needs a same-site proxy or a separately reviewed cookie design. See [cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).

Use exact origin comparison, Vary on Origin, explicit credential support and an allowlist for GET, POST and the Content-Type and X-CSRF-Protection headers. Reject writes lacking either exact Origin or the custom header, even for registration, login and non-browser clients. Document both in OpenAPI and command examples. The header is a fixed browser preflight requirement, never a secret. CORS response filtering alone would still allow simple requests to reach handlers. See [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

### Data integrity and session transitions

Use the existing unique index on lower(btrim(email)) for both lookup and duplicate enforcement. Bind parameters for expression lookups. A plain unique email selector is absent in Prisma. Insert once after hashing outside transactions. Translate only the normalized email collision to EMAIL_TAKEN. Separate prechecks alone can race. Reuse existing session indexes on refreshTokenHash and userId, the UUID primary key and restrictive user reference. No new index or migration.

Issue a signed HS256 JWT containing sub, sid, iat, exp, a fixed issuer and audience. Verify signature, pinned algorithm, purpose, issuer, audience, required claim types, UUIDs and time limits before accepting the subject. Use distinct random identifiers for new access tokens so same-second refreshes also replace the JWT. Recheck the active session and matching subject and load the current role on each protected request. Use the current stored role for the admin guard. This extra read allows immediate revocation and role changes. Purely stateless verification would leave a validity window. A request already authorized before logout can finish. Ownership checks on future resource queries must use the authenticated subject. See [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html).

1. **Login.** Verify credentials outside the transaction. Generate an independent session UUID and 32 cryptographically random bytes encoded as an opaque base64url refresh token. Persist its SHA-256 digest. Take one authoritative issuance instant in UTC at second precision and set expiry seven days later. Cap JWT expiry at the earlier of 900 seconds from issue and session expiry. Use remaining durations for cookie Max-Age. The server enforces both deadlines even if a browser keeps a cookie.
2. **Rotation.** Hash the submitted token. In a short Read Committed transaction lock the matching session row first. After acquisition, conditionally replace the hash only if it still matches, revokedAt is null and expiresAt is strictly greater than fresh database time (clock_timestamp()). Return the same session identity and deadline. Zero matches means INVALID_REFRESH. Never extend expiry, create another row or revoke the winner on stale input. Generate the replacement secret before locking. Prepare the signed response before commit, using a narrow synchronous signing callback if the locked result supplies the claims. A signing or persistence failure aborts the transaction. Send cookies only after commit.
3. **Logout.** Prefer the verified access identity and match both user and session. With expired or absent access, identify by the current refresh digest. Reject invalid signatures and never take a session id from the body. Lock and conditionally revoke the one active row with the same post-wait time check. A stable access identity survives token rotation. In a refresh-only logout race an already replaced digest cannot authorize logout. Return 401 without Set-Cookie and let the client retry with current cookies. Successful logout clears both. A late refresh response cannot restore a revoked session.
4. **Failure boundaries.** Lock at most one existing session, with no explicit user lock or external call during the lock. Bound waits and transactions within driver limits. Always roll back on failure. Avoid automatic retries on ambiguous commit outcomes. A response lost after committed rotation requires fresh login if no browser context received the successor. Preserve unrelated devices in every case.

### Provisioning and verification

Expose a development-only root seed command. Use an API-owned launcher for file selection and target checks, and a packages/db seed writer with injected configuration. Read ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD from a private operator environment for this invocation only. Never accept secrets in arguments, ship defaults, or run automatically. Share validation and hashing with registration. Check the exact development endpoint before connecting and authenticated database, role and schema inside the insertion transaction. Insert an explicit ADMIN once and refuse all collisions. Test the writer independently with a verified test target. Keep the public registration path unable to invoke provisioning.

Use Vitest for policies, fake ports and clocks. Exercise controller contracts with Supertest and the real migrated PostgreSQL database. Inject fresh test secrets, use independent cookie jars and verify database effects. Existing cleanup assumes one UUID across tables. Track generated user and session IDs for these tests, guard connections per WS-06 and clean children first. For refresh races hold one session lock, observe actual waiters from an independent connection and bound waits and teardown. Exercise role gates in a test-owned router without adding public endpoints.

## Risks / Trade-offs

- Concurrent tabs → The later SPA should share one in-flight refresh promise per instance and serialize refresh and logout across tabs using a same-origin Web Lock when available. Recheck /me after acquiring it. Broadcast only session-change signals. Without coordination, a loser should recheck /me once after the other tab finishes and never clear cookies on a stale 401. Retry the original request at most once, exclude auth calls from refresh interception and use Axios with credentials. Never store tokens in browser storage.
- Stolen refresh token → Strict single use blocks replay of an old value. A thief who rotates first may retain access. One stored digest cannot distinguish theft from a tab race. Family-wide replay detection would require additional state.
- Hashing cost and account discovery → Limit input size before expensive work. Duplicate registration deliberately reveals a conflict. Review traffic limits before an internet-facing launch.
- Clock differences → Use synchronized UTC clocks, exclusive expiries and database time after lock waits. Test equality and delayed acquisition separately.

## Migration Plan

Install and verify the approved dependencies and frozen lockfile. Generate the existing client, deploy existing migrations and exercise disabled mode before configuring the pair. Document the seed and verify login through the built API. To disable auth, remove both settings and restart. For rollback restore the prior API build and lockfile, preserving data. Revoke active sessions before re-enabling after suspected compromise. Replacing the JWT key alone leaves refresh hashes usable.
