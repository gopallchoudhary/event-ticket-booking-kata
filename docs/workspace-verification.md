# Workspace foundation verification

These are local infrastructure checks for `establish-workspace-foundation`. The proposal is in `4278138`, workspace tooling in `5300a19`, PostgreSQL configuration in `c750221` and CI in `820d22d`.

## Clean checkout

A fresh Windows clone of `820d22d` used Node.js 24.23.0, pnpm 11.25.0, Turborepo 2.11.14 and Docker Compose with PostgreSQL 17. The [README](../README.md) gives the full commands. Verification used separate Compose project names and temporary passwords.

- **WS-01** — `pnpm install --frozen-lockfile`, `pnpm -r list --depth -1`. Install succeeded with an unchanged lockfile. Found the root, both apps and six shared packages.
- **VERIFY-01** — `pnpm format:check`, `pnpm lint`, `pnpm check-types`. All passed. Both apps ran lint and strict type checks.
- **VERIFY-02** — `pnpm build`, `pnpm dev`. Both builds passed. A previous temporary server held port 8000 on the first startup attempt. After stopping the temporary processes, the API started on 8000 and Vite on 5173. Verified both exited during cleanup.
- **WS-02, WS-03** — Compose `up -d --wait`, `SELECT current_database()`, test `stop`, repeat development query. Returned `tickets_dev` and `tickets_test`. Development remained available. Missing test settings and a blank test password each failed with development credentials present.
- **VERIFY-05** — Review push and pull request workflow and run its checks locally. Read-only repository permissions. No commit-message exceptions or ignored failures. Hosted GitHub Actions and Linux execution remain unverified.

## Disposable checks

- **WS-01 and VERIFY-01** — A manifest mismatch made frozen installation fail without updating the lockfile. A web type mismatch, unused API variable and unformatted file each failed their corresponding check. Formatting verification left the file unchanged. Corrected inputs passed.
- **WS-03 and WS-04** — `git check-ignore -v --no-index` distinguished local settings from the three examples. Markdown and JSONL samples under `prompts/` retained their byte hashes through formatting, staging and checkout with automatic line ending conversion enabled.
- **VERIFY-02** — After removing disposable build outputs, a warm `pnpm build` restored both API files and all eight web files from cache.
- **VERIFY-03 and VERIFY-04** — `pnpm test:unit`, `pnpm test:integration`, `pnpm test:component` and `pnpm test:e2e` selected only their own temporary samples. Unit discovery ran without database settings. Supertest and Playwright ran twice each. `pnpm test:coverage` produced fresh backend V8 line, branch and function results without the stale report or web sources. All five commands failed on empty discovery and deliberate assertion failures.

No sample tests were committed. Application tests and coverage start with environment validation. The active Codex CLI session awaits complete native export and the author's reflection is pending review.
