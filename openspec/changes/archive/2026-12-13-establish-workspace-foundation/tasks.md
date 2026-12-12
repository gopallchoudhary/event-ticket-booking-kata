# Tasks

These tasks cover infrastructure. Verify each item before marking it complete. Use disposable fixtures for tooling checks and keep them out of the assessment test suite. Leave the first application test for `validate-application-environment`.

For each commit, inspect status and staged and unstaged diffs, stage only related changes, and follow `AGENTS.md` for Conventional Commits, accurate AI assistance, two blank lines and co-author trailers. Verify the recorded message with `git log -1 --format=%B`.

## 1. Protect local files and assessment evidence (WS-03, WS-04)

- [x] 1.1 Ignore local application settings, build output, coverage and browser reports. Use `git check-ignore -v --no-index` to confirm all real env paths including `apps/api/.env.test` are ignored and all three example paths are trackable.
- [x] 1.2 Establish `prompts/`, exclude it from formatting and disable Git line-ending conversion there. In a disposable checkout with automatic conversion enabled, compare byte digests of Markdown and JSONL samples before formatting, in the index and after checkout.
- [x] 1.3 Add the README section `My AI Usage` with actual tool contributions and export handling. Verify each available session is accounted for as preserved or pending, record only permitted redactions and leave personal reflection for the user to supply or verify.

## 2. Make workspace setup reproducible (WS-01)

- [x] 2.1 Add private manifests for contracts, services, repositories and db. Verify the recursive package listing discovers both apps and all six shared packages without circular links or fabricated runtime exports.
- [x] 2.2 Check compiler, lint, Vite, tsup and test-tool peer compatibility. Align TypeScript and Node 24 declarations, update the pnpm lockfile and verify a frozen reinstall leaves it unchanged.
- [x] 2.3 Replace starter setup instructions with actual prerequisites, package roles and install and development commands. Run them in a clean copy, then introduce manifest drift there and verify that frozen installation fails without rewriting the lockfile.

## 3. Verify the root quality and build commands (VERIFY-01, VERIFY-02)

- [x] 3.1 Share strict compiler settings with runtime-specific overrides. Add the missing web check and verify `pnpm check-types` catches a temporary web type error in a disposable copy and passes after removal.
- [x] 3.2 Wire the shared lint baseline to both apps, preserve web-specific rules and ensure errors fail the command. Verify `pnpm lint` detects a temporary API violation and succeeds on the clean scaffold.
- [x] 3.3 Add `pnpm format:check` with the same scope as the formatter. Verify a deliberately misformatted copy fails without byte changes, then verify the formatted baseline passes and exports remain unchanged.
- [x] 3.4 Review the installed Turbo documentation, correct the output and input declarations and remove redundant app overrides. Run `pnpm build` cold and from a warm cache with missing outputs in a disposable copy. Verify both entry points and referenced assets reappear.
- [x] 3.5 Document the root commands and confirm their output lists the expected app checks. Verify the managed Turborepo block remains intact and generated files are absent from the tracked diff.

## 4. Prepare isolated test runners (VERIFY-03, VERIFY-04)

- [x] 4.1 Install the agreed Vitest and V8 tooling, configure backend unit discovery and verify `pnpm test:unit` runs only a disposable unit sample offline with database settings absent.
- [x] 4.2 Add Supertest and its types, separate API and repository integration discovery and verify `pnpm test:integration` runs an isolated HTTP probe twice without cached results or mocked database behavior.
- [x] 4.3 Configure React Testing Library, its DOM peer and the web-only DOM environment. Verify `pnpm test:component` executes a disposable render check and excludes backend and browser suites.
- [x] 4.4 Configure Playwright browser discovery and verify two consecutive `pnpm test:e2e` runs execute a local disposable browser probe each time. Confirm Vitest excludes that probe.
- [x] 4.5 Configure fresh backend V8 reports. Run `pnpm test:coverage` against a disposable measured source and verify line, branch and function results exclude stale output and frontend sources.
- [x] 4.6 Document suite commands, test locations, browser prerequisites and expected empty-suite exits. Check each explicit runner fails for a deliberate assertion failure and for empty discovery. Confirm no sample tests, reports or empty-suite overrides enter the project.

## 5. Isolate local PostgreSQL targets (WS-02, WS-03)

- [x] 5.1 Supply the three application-specific examples with placeholders and public-only web settings. Review the staged examples for secrets and confirm existing local settings remain untouched.
- [x] 5.2 Configure Compose with separate project identities, volumes, ports, database names and readiness checks. Start both targets, verify their actual database identities and confirm stopping the test project leaves development reachable.
- [x] 5.3 Document explicit start, readiness and non-destructive stop commands for each target. Reproduce them in an isolated environment and confirm the test command fails with only development settings, even if development variables are exported.

## 6. Establish initial continuous integration (VERIFY-05)

- [x] 6.1 Configure push and pull request checks for frozen install, formatting, lint, strict types, builds and a disposable PostgreSQL readiness check. Inspect workflow permissions and reproduce the commands locally without private developer settings.
- [x] 6.2 Document active checks and the activation of each pending suite with its first real test. Verify there are no commit-message exclusions or suppressed failures, and demonstrate failure and recovery with a temporary broken check followed by a corrected run. Record hosted results only when actually observed.

## 7. Verify the complete foundation (WS-01 through WS-04, VERIFY-01 through VERIFY-05)

- [x] 7.1 Follow the README from a clean checkout, repeat the frozen install, quality checks, both builds and database isolation checks together. Record commands, actual outcomes, commit hashes, pending sessions and any unverified hosted or platform checks.
- [x] 7.2 Review the final tracked diff for application behavior changes, credentials, generated output and sample tests. Verify strict OpenSpec validation passes and all completed tasks have supporting evidence.

## Workflow follow-up

- Review the verified change before using the supported archive workflow.
- In the next change, start with a real missing environment-validation behavior. Run and inspect a meaningful failure, commit RED, implement the minimum fix, rerun the new and regression tests and commit GREEN. Commit a verified refactor separately only when useful.
