# Proposal

## Why

The current root checks can succeed while skipping API linting and web type checking. Before the first environment-validation test, contributors need a reproducible install, verifiable builds, an isolated test database and reliable evidence of what actually ran.

## What Changes

- Register the four empty shared packages and align strict TypeScript, lint, format and build checks across the Express and Vite workspaces.
- Provide separate development and test PostgreSQL targets through Docker Compose. Keep local settings private and document setup using safe application-specific examples.
- Prepare isolated unit, HTTP and repository integration, component and browser test commands, with backend V8 coverage and clear handling of empty suites.
- Add initial GitHub Actions checks for pushes and pull requests. Make failures visible and preserve the commit sequence through subsequent successful revisions.
- Replace the root starter instructions with verified setup steps. Protect native AI exports from automatic formatting and line-ending conversion.

## Capabilities

### New Capabilities

- `development-workspace` - Reproducible local setup, separate PostgreSQL targets and protection of local settings and assessment exports.
- `delivery-verification` - Consistent local and CI checks, test selection, build outputs and truthful reports.

### Modified Capabilities

## Impact

**Scope.** Root pnpm and Turborepo configuration, lockfile, both apps' tooling, the six packages under `packages/`, Compose, GitHub Actions, Git attributes, ignore rules, `prompts/` and README. No existing OpenSpec capabilities or prior changes are required.

**Assessment.** The assessment requires persistent storage, test-first development, actual test results and faithful AI histories. The workspace layout, split test commands, Compose and CI are project choices supporting those obligations.

**Boundaries.** No application logic, API changes, environment factory edits, Prisma client, schema, migrations, seeds, database cleanup, feature tests or deployment. The next change, `validate-application-environment`, begins behavioral TDD. The subsequent API and database change owns migration parity and cleanup safeguards.

**Risks.** Mixed compiler versions, stale build outputs, wrong database selection and empty test suites can give misleading results. Verify dependency compatibility on Node 24 and prove each check against the actual workspace before accepting the setup.
