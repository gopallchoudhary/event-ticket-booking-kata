# Design

## Context

At `fdfefae`, `apps/api/src/env.ts` has a private Zod factory and immediately calls it with `process.env`. Its positive integer check accepts `65536`, `8e3` and `0x1F40`. The existing port default and ordinary decimal conversion already work. The entry point imports a prebuilt Express app, repeats the port fallback and catches errors only after import evaluation. Neither startup script loads an API file.

The workspace provides isolated Vitest projects and V8 reporting. No application tests are tracked. See [the proposal](proposal.md) for the scope of the first test-driven change.

## Goals / Non-Goals

Keep validation deterministic, isolate file access at the API boundary and make unsuccessful startup observable without opening a socket. Preserve the existing HTTP behavior on successful startup.

These are application-local functions for configuration and composition. No controllers, services, repository interfaces, shared DTOs or database operations are involved. There is no user identity, authorization decision, transaction or inventory lock in this change. Network bind errors and graceful shutdown remain separate from configuration errors.

## Decisions

### 1. Separate the factory from process startup (ENV-01 to ENV-03)

Keep an exported `createEnv(input: NodeJS.ProcessEnv)` in `apps/api/src/env.ts`. Use the installed Zod schema and `safeParse`. Infer the successful type and return only the two validated fields. Neither import nor validation may consult global settings, touch files, log or start the API. A module-level configuration singleton makes import order affect tests.

Check the complete port string for ASCII digits before decimal conversion and the inclusive range check. Generic numeric coercion accepts other bases and exponents. Prefix parsing would accept trailing garbage. Apply defaults exclusively on absence. Use the same mode definition for early source selection and final parsing to avoid divergent rules.

On failure, throw an error with known field names and fixed corrective text. Avoid serializing Zod issues, raw input, environment dumps or uncaught error objects. This keeps diagnostics useful even if an operator pastes a credential into the wrong field.

### 2. Select the source once (ENV-04 and ENV-05)

Use the launcher's `NODE_ENV` as the sole selector. Resolve it before any file access. Absence means development, preserving clean startup. Ignore any `NODE_ENV` inside files so a file cannot choose its own role. Document this proposed policy beside the launch commands.

| Process mode | Optional API file | Effective port, in order |
| --- | --- | --- |
| absent or `development` | `apps/api/.env` | process, file, 8000 |
| `test` | `apps/api/.env.test` | process, test file, 8000 |
| `production` | none | process, 8000 |

Resolve files relative to the API module so the source under `src/` and the bundle under `dist/` both use the package directory. Read only the selected file, treating only a missing file as optional. A read error is fatal. Use the installed `dotenv.parse` on the contents and take only the parsed `PORT`. Standard file quoting and whitespace rules apply before validation. Do not trim the decoded value. A defined process port wins even when empty. Do not populate or mutate `process.env` with file contents.

This preserves the existing separation of Compose passwords. An absent test file can supply no API port and still allow the API default. WS-02 continues to require explicit test database settings before any database work.

The installed Turbo 2.11.14 guide describes strict environment filtering. Scope `PORT` and `NODE_ENV` to the API development task, preserving its uncached, persistent behavior. Avoid global passthrough or loose mode. Check the installed guide again before editing the task. Exercise both `pnpm dev` and `pnpm --filter api dev` because the latter bypasses Turbo.

### 3. Validate before constructing the app (ENV-06)

In the entry point, resolve and validate the configuration within the startup error boundary. Change the eager Express export to a small application factory so static imports cannot initialize the app prematurely. Only after validation succeeds, create the app and HTTP server once and listen with the validated number. Remove the second conversion and fallback. Announce readiness only after listening.

On a configuration failure, emit one safe diagnostic to stderr, set a nonzero exit status and return without constructing the app. Use the API process exit for verification. A development watcher may remain alive to restart it.

### 4. Prove each behavior at the smallest useful level (VERIFY-06)

- **First RED.** Expose the existing factory unchanged as minimal test scaffolding and run with a valid ambient environment. Assert that `createEnv` rejects `PORT=65536`. The failure must show the call returned normally. A missing export, import exception, unrelated mode assertion or bind failure is invalid evidence. The first GREEN adds only the missing upper bound.
- **Unit tests.** Use colocated Vitest tests with explicit inputs. For import isolation use a fresh module load and restore temporary process state. For source selection use controlled file reads and real parsing. For startup observe construction, listening and diagnostics with boundary spies. No unit test needs real credentials, network or a database.
- **CI.** With the first RED commit, run the existing `pnpm test:coverage` as a required step before database setup. It runs the complete unit project with V8, so CI needs only one execution. Keep `pnpm test:unit` for quick feedback. Retain failed and empty suite exits. Label results as backend unit coverage and report remaining suites accurately. Do not impose new percentage gates.
- **Smoke checks.** In a disposable checkout with synthetic files, check the root and package commands and the built `pnpm --filter api start`. Verify an actual selected port and a failing direct process. Close temporary processes. These checks complement the unit suite without adding an endpoint or requiring Prisma.

## Risks / Trade-offs

- **Configuration drift** → Document the exact mode names and decimal syntax. An explicit bad value must fail visibly.
- **Mode leakage** → Never chain local files. Test conflicting file values and a missing test file. Set production mode explicitly at launch.
- **Unexpected output** → Use synthetic markers to check stderr and stdout for leaks. Limit diagnostics to the known setting or selected file name.
- **Misleading test history** → Record already passing behavior as regression coverage. Preserve genuine failing commits for missing behavior only.

## Migration Plan

No data migration is required. Review existing settings privately, replace nondecimal ports and set the mode in the launcher. Leave local files untouched. If rollback is needed, revert the affected startup and configuration changes together and keep CI consistent with the tests present on the resulting revision. Preserve the original TDD commits.
