# Design

## Context

The Node 24 server bundles three workspace packages and resolves @repo/db at runtime. Prisma reads KATA_MIGRATION_URL. Local scripts only allow isolated development and test databases.

## Goals / Non-Goals

Deliver one verified API image by digest. Leave the operator's .env and certificate state on EC2. No change to HTTP contracts, schema, local database safeguards or frontend.

## Decisions

- Gate release on verify in the same workflow. Serialize releases and skip stale commits. Identify the host using a trusted known_hosts entry. Send allowlisted files only.
- Build in Linux from an allowlisted monorepo context. Include Prisma CLI and migrations in the same versioned image to run a one-shot migration service. This increases size but keeps API and migrations in lockstep.
- Compose selects only the pooled URL and JWT for the long-running API. The one-shot process validates that direct and pooled TLS URLs target the same Neon endpoint and database, then runs migrate deploy. Fail before replacing the running service. Use unit tests for URL checks and the existing isolated PostgreSQL suite for migration history.
- Traefik uses file routing on a shared network and persistent ACME state. Only 80 and 443 are published. Test Compose with dummy values and exercise failure recovery locally.
- Keep the last healthy release on disk. Verify HTTPS health, readiness and authentication availability before promoting a release. Restore the previous compatible image on failed probes. Never reverse database migrations automatically.

## Risks / Trade-offs

Replacing one API may interrupt requests. Require backwards-compatible migrations. Verify host access, DNS, Docker permissions and registry visibility before the first release. Live checks require operator-managed infrastructure.
