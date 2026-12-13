# Spec Delta

## Purpose

Deliver verified API revisions to EC2 while protecting production settings and recovering from failed releases.

## ADDED Requirements

### Requirement: DEPLOY-01 Verified publication
Only a successful push verification on main SHALL permit release of its API image. Releases MUST serialize and select an immutable image digest.

#### Scenario: Verified revision
- **WHEN** verification passes for the current main push
- **THEN** the release publishes a revision-tagged image and selects its digest

#### Scenario: Untrusted or failed revision
- **WHEN** the run is for a pull request, another branch or a failed check
- **THEN** no release job runs

### Requirement: DEPLOY-02 Operator controlled configuration
Deployment SHALL preserve the manually installed EC2 environment and certificate storage. It MUST verify SSH server identity and reject missing settings or conflicting Neon targets before migrating.

#### Scenario: Unsafe rollout
- **WHEN** the server identity is unknown, settings are missing or database endpoints disagree
- **THEN** the rollout fails without migrating or replacing the running API

#### Scenario: Valid rollout
- **WHEN** both TLS connections identify the same Neon database
- **THEN** committed migrations use the direct connection and the API receives the pooled connection without migration credentials

### Requirement: DEPLOY-03 Release checks and recovery
The API SHALL be exposed through HTTPS. Deployment MUST check health, database readiness and unauthenticated session rejection before recording success.

#### Scenario: Successful checks
- **WHEN** the public endpoints return 200, 200 and 401 respectively within the retry budget
- **THEN** the release is recorded as healthy

#### Scenario: Deployment failure
- **WHEN** migration fails or the replacement fails its checks
- **THEN** the job fails and retains or attempts to restore the previous healthy release when available without reversing schema changes
