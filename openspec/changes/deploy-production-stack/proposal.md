# Proposal

## Why

The verified API needs a repeatable path from GitHub to the existing Ubuntu EC2 host while the operator retains control of credentials. Deployment is an optional assessment enhancement.

## What Changes

- Publish a versioned Linux API image to Docker Hub after successful main branch verification.
- Release through SSH and Docker Compose with Traefik HTTPS, guarded Neon migrations and recovery checks.
- Document manual server configuration. Keep Vercel, administrator provisioning, remote account setup and actual publication outside this implementation.

## Capabilities

### New Capabilities

- `api-deployment` covers production image delivery, configuration isolation and release recovery.

### Modified Capabilities

None.

## Impact

The existing delivery-verification workflow gates releases. The image packages apps/api and its workspace dependencies including packages/db and uses the existing API probes and production environment contract. SSH access, DNS and a compatible Neon schema must be checked before rollout. One instance can experience brief downtime.
