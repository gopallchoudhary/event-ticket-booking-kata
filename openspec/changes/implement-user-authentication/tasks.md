# Tasks

Read AGENTS.md and the proposal, both deltas and design before applying. Place tests under the owning workspace's tests/unit or tests/integration, grouped by feature. Use tests/ for helpers. Mechanical installation and wiring need no artificial failures.

For each missing behavior within each task, write one focused test, run it and confirm the intended assertion fails with healthy infrastructure. Commit RED before writing the minimum GREEN implementation. Run the focused and relevant regression tests before committing GREEN. Commit meaningful refactors separately after rerunning checks. Never prepare an entire suite ahead of implementation. Review diffs and staged files at each step, use Conventional Commits and the required AI attribution with two blank lines, and verify each commit message. Check a task only after verification.

## 1. Workspace and configuration (ENV-08, AUTH-11)

- [ ] 1.1 Inspect native installation requirements and approved package versions. Wire contracts, bcrypt, cookie-parser, JWT and required types in their owning packages. Verify frozen install, credential-free generation, package resolution and a built API launch without keys.
- [ ] 1.2 Drive the optional auth pair with isolated source tests. Verify conflicting local files and process values, no fallback across modes, and the unchanged two-field createEnv result.
- [ ] 1.3 Test partial settings, blanks, malformed hex, wildcard and invalid origin components separately. Verify private failure before Express creation, valid HTTPS and loopback exceptions, and unaffected migration tooling.
- [ ] 1.4 Drive disabled mode with Supertest for all five known routes. Verify 503 AUTH_UNAVAILABLE without cookies or writes, unchanged unknown paths and both public probe contracts with and without storage.
- [ ] 1.5 Document private settings and disabled mode in README and commented API examples. Verify copied examples start cleanly and no key reaches client configuration or build output.

## 2. Browser and error boundaries (AUTH-05, AUTH-10, AUTH-11)

- [ ] 2.1 Test exact-origin credentialed preflight in Supertest. Verify status, allowed headers, Vary and absence of grants for unrelated origins.
- [ ] 2.2 Drive Origin and custom header checks separately on a test-owned router. Assert rejected writes cannot dispatch, set cookies or modify state. Verify no-store and the safe error envelope.
- [ ] 2.3 Drive JSON media requirements for credential submissions. Check unsupported media, malformed JSON and existing HTTP-03 fallback behavior. Document required headers, preflight and error codes in OpenAPI and README.

## 3. Registration (AUTH-01–03, AUTH-11)

- [ ] 3.1 Drive strict shared schemas with name and email boundaries, normalization and unknown fields including role. Verify only the four permitted user fields can reach a response.
- [ ] 3.2 Drive creation password rules with 14 and 15 code points, byte lengths 72 and 73, multibyte characters, whitespace and invalid text. Verify secrets remain unchanged and absent from diagnostics.
- [ ] 3.3 Test registration with a fake user repository and password adapter. Verify USER assignment, hashed storage input and zero session creation. Separately verify real bcrypt comparison and independent salts.
- [ ] 3.4 Exercise the concrete insert and error translation against existing PostgreSQL migrations. Verify normalized duplicate rejection leaves the original user intact and unrelated failures do not become EMAIL_TAKEN.
- [ ] 3.5 Extend guarded integration fixtures for generated account and session IDs. Verify identity on the actual test transaction and child-first teardown after success and failure while preserving an unrelated account.
- [ ] 3.6 Drive the register route through Supertest. Check exact 201 profile, 400 and 409 bodies, stored hash, absence of cookies and sessions, and protection against self-promotion. Document the contract and verify the example.
- [ ] 3.7 Force competing normalized inserts on independent connections with a controlled lock and bounded teardown. Assert one 201, one 409 and exactly one account after both complete.

## 4. Login and credential issuance (AUTH-02, AUTH-04–05, AUTH-11)

- [ ] 4.1 Drive strict login input checks separately from account creation. Verify normalized email lookup against PostgreSQL and identical 401 failures for unknown email and incorrect password with fake ports and no session writes.
- [ ] 4.2 Test token creation with controlled time and injected randomness. Verify JWT claims, distinct identifiers, 900-second lifetime, opaque refresh entropy and digest-only persistence inputs.
- [ ] 4.3 Drive session creation against real PostgreSQL. Verify fixed seven-day deadlines, unique hashes, correct user links and two independent sessions. Inject a pre-commit failure and check rollback.
- [ ] 4.4 Drive cookie issuance using local and HTTPS response headers. Verify exact paths, HttpOnly, SameSite, Secure policy, lifetimes and no Domain. Ensure raw credentials appear only in the intended Set-Cookie fields.
- [ ] 4.5 Wire POST login and test two independent Supertest agents, credential failures, unavailable storage and safe diagnostics. Verify status, body, session count and no cookies on failure. Update OpenAPI and exercise the documented login sequence.

## 5. Authorization and administrator provisioning (AUTH-06–07, AUTH-12)

- [ ] 5.1 Test JWT verification with controlled time. Reject wrong algorithm, signature, issuer, audience, claim types, missing claims and exact expiry. Verify cookie-only authentication and no repository call for invalid JWTs.
- [ ] 5.2 Drive the active session and profile query against PostgreSQL. Check subject mismatch, missing session, revocation, exact expiry and role changes. Verify failures cannot dispatch or authorize on a database outage.
- [ ] 5.3 Exercise GET /api/auth/me with real cookies. Check the exact public profile, ignored caller-supplied identity, 401 for refresh-only access and no cookie mutation. Document the current-user contract.
- [ ] 5.4 Drive role middleware on a test-owned Express router. Verify anonymous 401, USER 403 and ADMIN success, then verify demotion takes effect on the next request with the same JWT.
- [ ] 5.5 Test seed input and endpoint refusal before mutation. Verify absent credentials, failed identity checks and unsafe modes exit nonzero without secret output. Keep the operator command separate from startup.
- [ ] 5.6 Verify the seed writer against a guarded disposable database. Test a successful admin login, repeat execution, normalized USER collision and unchanged stored credentials. Document and rehearse the development command privately.

## 6. Rotation and revocation (AUTH-05–06, AUTH-08–11)

- [ ] 6.1 Drive refresh policy using fake ports and a clock. Verify access expiry permits refresh, a short remaining lifetime caps both credentials and rotation never extends the session.
- [ ] 6.2 Test conditional replacement against PostgreSQL with unknown, stale, revoked and expired digests. Hold a lock past expiry and verify rejection after acquisition. Inject failure before commit and verify the old digest remains usable.
- [ ] 6.3 Exercise POST refresh through Supertest. Verify replacement cookies and user response, unchanged session identity, 401 INVALID_REFRESH on replay, no Set-Cookie on failure and usability of the winning pair.
- [ ] 6.4 Observe two overlapping refresh attempts with independent connections, a blocking transaction and a bounded observer. Verify one 200, one 401, one replacement hash and an unaffected second session.
- [ ] 6.5 Drive logout selection and conditional revocation. Test access priority, expired-access fallback, invalid proof, repeated logout and caller-supplied identity. Verify exactly one session changes.
- [ ] 6.6 Exercise POST logout with two real cookie jars. Verify empty 204, matching cookie expiry attributes, immediate rejection of saved access and refresh credentials and continued access for the second device.
- [ ] 6.7 Force both refresh and logout orderings under contention. Verify no session resurrection, rejection of late credentials and the stale refresh-only fallback case. Release every connection on assertion failure.
- [ ] 6.8 Document refresh and logout in OpenAPI and README. Compare examples with Supertest and explain expiry, lost responses, the later SPA's single-flight and cross-tab behavior and same-site deployment limits.

## 7. Integrated verification

- [ ] 7.1 Reproduce the documented frozen install, generation, formatting check, lint, types, builds and unit coverage before guarded test migration. Run integration twice and combined V8 coverage. Record actual totals, gaps and unrun hosted checks.
- [ ] 7.2 Exercise the built API from disabled startup through registration, login, profile, rotation and logout on isolated storage. Check all four POST routes reject untrusted origins, probes survive storage loss and no sensitive markers appear in logs or tracked files.
- [ ] 7.3 Run strict OpenSpec validation. Cross-check every scenario against test evidence and actual RED and GREEN commits. Update the verification record and My AI Usage, preserve complete permitted histories or explicitly record pending exports, and verify a clean task-scoped diff.
