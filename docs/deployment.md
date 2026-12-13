# Deploy the API on EC2

The [release job](../.github/workflows/verify.yml) runs after successful workspace verification on pushes to `main`. Pull requests and failed checks cannot publish. Only one release runs at a time. A queued job checks the current main revision before building. A push during an active rollout may deploy after it finishes.

## Prepare the host once

1. Point `eventbookingbackend.gopalchoudhary.dev` to a stable address on the instance. Ensure the hostname resolves from EC2 too. Traefik needs TCP 80 and 443 for HTTP redirection, Let's Encrypt and HTTPS. Leave port 8000 internal. Check for stale IPv6 records.
2. As the SSH deployment user, verify `docker version`, `docker compose version`, `curl --version` and write access to `/home/ubuntu/eventbooking-api`. Use Compose with support for `up --wait --wait-timeout`. For a private Docker Hub repository, sign in once as that user using a pull-only token.
3. Allow the deployment runner to reach SSH on TCP 22 through an approved network path. Laptop access alone cannot establish runner access. If SSH allows only your laptop, arrange a restricted runner with approved egress and adjust the runner label before rollout. Avoid opening SSH globally.
4. Create the environment file manually. Keep it outside all release subdirectories.

```sh
cd /home/ubuntu/eventbooking-api
umask 077
touch .env
chmod 600 .env
nano .env
```

Use [the blank template](../deploy/.env.example). Rotate exposed credentials before installation. Keep each value on one line and use single quotes around URLs if needed to preserve literal dollar signs.

| Key                   | Value                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`        | Direct Neon URL for Prisma migrations, with schema change privileges                             |
| `DATABASE_URL_POOLED` | Pooled Neon URL for the API, preferably with a separate application role                         |
| `JWT_ACCESS_SECRET`   | Stable random signing key of 64 hex digits, e.g. generated privately with `openssl rand -hex 32` |
| `ACME_EMAIL`          | Email for the certificate account                                                                |

Copy both URLs from the same [Neon connection dialog](https://neon.com/docs/guides/prisma). Use the standard endpoint and its `-pooler` counterpart on port 5432. Use the same database name with letters, digits, underscores or hyphens. Supported query settings are `sslmode=require` or `sslmode=verify-full` and optional `channel_binding=require`. Check the intended production branch yourself. The guard compares endpoints and database names and cannot identify a wrong branch selected consistently for both URLs.

Compose maps the pooled value to the API's process `DATABASE_URL`, sets production mode, port 8000 and `WEB_ORIGIN=https://eventbooking.gopalchoudhary.dev`. Only the migration service receives the direct connection. Keep these secrets out of Vercel and Git. The workflow never reads or replaces the host file. Use `docker compose config --quiet` for validation since plain config output can reveal values.

## Configure GitHub Actions

Use the GitHub `production` environment restricted to main. Set these Actions secrets at environment or repository level.

| Secret                                  | Meaning                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` | Docker Hub account and token with push access to its `eventbooking` repository                          |
| `SSH_HOST`, `SSH_USER`, `SSH_KEY`       | EC2 hostname or address without a scheme, login user and corresponding multiline private deployment key |
| `SSH_KNOWN_HOSTS`                       | Verified OpenSSH host entry for the exact SSH_HOST value                                                |

Obtain the server public host key over an already trusted EC2 connection with `cat /etc/ssh/ssh_host_ed25519_key.pub`. The secret has the form `<SSH_HOST> ssh-ed25519 <public-key-base64>`. This identifies the server and is distinct from the user key in authorized_keys. If the host key changes, verify the replacement through a trusted channel.

The runner defaults to Linux x86-64. For a Graviton host (`uname -m` prints `aarch64`), set the repository variable `EC2_ARCH=arm64` and confirm access to the GitHub ARM runner. Actions does not consume database or JWT secrets. Remove unused copies after checking other workflows.

## Release and recovery

A verified main push publishes `<username>/eventbooking:<commit-sha>`. SSH transfers only the image digest reference, Compose file, routing file and release script into a new `release-<run>-<attempt>` directory. The fixed Compose project preserves certificate storage. The first rollout may take longer while Traefik obtains a certificate.

Before a schema change, verify a recovery point and compatibility with the previous API. The release checks required settings, pulls the images, validates the signing key and runs `prisma migrate deploy`. Migration failure stops replacement. Inspect the migration history before retrying. Never reset production. Admin seeding is separate and the existing development seed deliberately rejects production.

After replacement the job checks these HTTPS responses from EC2. Confirm them from outside EC2 after the first deployment.

| Path                           | Expected status |
| ------------------------------ | --------------- |
| `/api/health`                  | 200             |
| `/api/ready`                   | 200             |
| `/api/auth/me` without cookies | 401             |

Success atomically updates the `current` filename pointer. Failed startup or HTTPS checks trigger an attempt to restore the last successful release and leave the job failed. The first release has no fallback. A single host may experience brief downtime. Rollback preserves database changes, operator settings and certificate state. A lost SSH connection can require manual recovery.

To inspect or restore the last recorded healthy release, run these commands from the deployment directory after confirming schema compatibility and that no deployment is active.

```sh
cd /home/ubuntu/eventbooking-api
release=$(cat current)
export API_IMAGE=$(cat "$release/image")
docker compose -p eventbooking-api --env-file .env -f "$release/compose.yaml" ps
# Only for recovery
docker compose -p eventbooking-api --env-file .env -f "$release/compose.yaml" up -d --wait api traefik
```

Keep the previous image and release files available. Monitor disk space and retire older releases after verification. Never remove the certificates volume during an update.

Vercel remains a separate deployment. Set the public build variable `VITE_API_URL=https://eventbookingbackend.gopalchoudhary.dev/api` and use the production frontend domain for login, refresh and logout checks. Preview domains are outside the API's allowed origin.
