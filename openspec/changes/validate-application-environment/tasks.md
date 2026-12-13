# Tasks

Read `AGENTS.md` and the change artifacts first. For each missing behavior below, write one focused test, run it, inspect the intended assertion failure and commit RED before changing behavior. Implement the minimum fix, rerun the focused and regression tests, then commit GREEN. Verify and commit a separate refactor only if useful. Add regression tests for already working cases without manufacturing failures.

Inspect status, staged and unstaged diffs before every commit. Use scoped Conventional Commits with accurate AI assistance and the required co-author trailer after two blank lines. Verify each message with `git log -1 --format=%B`. Mark each task only after verifying its stated outcome.

## 1. First application test and CI activation (ENV-01, VERIFY-06)

- [x] 1.1 RED. Expose the existing `createEnv` without changing validation. Add only the `PORT=65536` rejection test in `apps/api/src/env.test.ts`. Run `pnpm test:unit` with a valid ambient environment. Confirm the call returns instead of throwing. In this same RED commit, require `pnpm test:coverage` before database setup in CI, update the pending list and verify the command fails on that same assertion. Commit before adding the bound.
- [x] 1.2 GREEN. Add only the upper bound. Run `pnpm test:unit` and `pnpm test:coverage`, confirm both pass and inspect fresh backend unit line, branch and function results before committing.
- [x] 1.3 Document the active CI check and remaining suites in the README. Verify the workflow still fails on empty discovery by running its coverage command in an isolated copy without the test. Confirm the normal checkout passes without database credentials or a running database.

## 2. Port syntax and import isolation (ENV-01, ENV-03)

- [x] 2.1 Test a fresh factory import with an invalid ambient port. Prove eager validation causes the failure, move the runtime call to the API entry point and verify import succeeds without file access or startup. Restore all temporary environment and module state.
- [x] 2.2 Start with an accepted exponent such as `8e3`. Enforce the full decimal string rule before conversion. Verify rejection of hexadecimal, signs, fractions, padded or blank values, non-ASCII digits and trailing text with focused tests.
- [ ] 2.3 Add regression cases for missing input, both inclusive bounds, leading zeros, all zeros and overflow. Run the unit suite and check the README port examples agree with the numeric results and failure cases.

## 3. Runtime mode and safe results (ENV-02, ENV-03, ENV-06)

- [ ] 3.1 Test preservation of an explicit mode and validate the three exact allowed strings. Verify rejection of blank, padded, mixed-case and unknown values. Drive the missing-mode default separately and confirm it resolves to development even when the test process uses test mode.
- [ ] 3.2 Check independent calls with conflicting ambient settings, frozen input objects and unrelated synthetic credentials. Repeat after a failed call. Verify the output contains exactly `NODE_ENV` and numeric `PORT`, and that inputs and process settings remain unchanged.
- [ ] 3.3 Verify configuration errors identify each invalid field without echoing sentinel values. Use safe fixed diagnostics for validation failures. Run the focused tests and document the accepted mode names and default.

## 4. Select API settings at launch (ENV-04, ENV-05)

- [ ] 4.1 Exercise the runtime loader with controlled file reads and real parsing. Verify development reads only the API package's `.env`, ignores file mode overrides and unrelated keys, and uses 8000 when that file is absent.
- [ ] 4.2 Drive test-mode selection with conflicting files. Verify only `.env.test` contributes settings and a missing test file never causes a development read. Prove production and invalid modes perform zero file reads.
- [ ] 4.3 Test process precedence over file values, including empty and malformed overrides. Verify a rejected override cannot fall back. Simulate an access error separately and verify a safe source-specific failure instead of treating it as an absent file.
- [ ] 4.4 Review the installed Turbo guidance and check the root development task with explicit process settings. Forward only the two settings to API development as needed. Verify its task configuration preserves strict filtering, disables caching and stays persistent. Document file locations and precedence in the README and check that examples contain no real credentials.

## 5. Start only after validation (ENV-04 through ENV-06)

- [ ] 5.1 Observe app construction and HTTP startup with boundary spies. Drive the failure case before replacing eager Express construction with a factory. Verify invalid settings and file read failures produce a nonzero status, a safe diagnostic and zero construction, listen or readiness calls.
- [ ] 5.2 Verify valid startup resolves settings before constructing the app once, listens once on the validated numeric port and reports readiness only when listening. Remove redundant port handling and rerun the startup and factory tests. Document how to diagnose invalid launch settings.
- [ ] 5.3 In a disposable checkout, exercise `pnpm dev`, `pnpm --filter api dev` and the built `pnpm --filter api start` with conflicting process and file ports. Verify actual port selection, clean startup on 8000 and a direct invalid launch with nonzero exit and no leaked markers or stack. Stop temporary process trees and verify they exited.

## 6. Verify the complete change

- [ ] 6.1 Run `pnpm format:check`, `pnpm lint`, `pnpm check-types`, `pnpm test:unit`, `pnpm test:coverage`, `pnpm build` and `openspec validate validate-application-environment --strict`. Record actual outcomes, coverage scope, unverified hosted checks and commit hashes. Review the diff for secrets, local files and unrelated edits.
- [ ] 6.2 Verify the RED and GREEN history and AI trailers against the executed checks. Account for every applicable AI history as preserved in native form or pending complete export, and verify the README describes actual assistance without inventing user reflection.

## Workflow follow-up

- Review the completed change and its evidence before archiving through OpenSpec.
