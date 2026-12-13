#!/usr/bin/env bash
set -euo pipefail
# Run from the operator-owned directory. Each release has its own Compose files.
umask 077
candidate=$(basename "$(dirname "${BASH_SOURCE[0]}")")
test -s .env || { echo "Missing EC2 .env" >&2; exit 1; }

select_release() {
  [[ "$1" == release-* && "$1" != */* ]] || return 1
  API_IMAGE=$(cat "$1/image") || return 1
  export API_IMAGE
  stack=(docker compose -p eventbooking-api --env-file "$PWD/.env" -f "$PWD/$1/compose.yaml")
}

status() {
  curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' \
    "https://eventbookingbackend.gopalchoudhary.dev/api/$1"
}

activate() {
  "${stack[@]}" up -d --wait --wait-timeout 90 api traefik || return 1
  for ((attempt=1; attempt<=18; attempt++)); do
    if [[ $(status health) == 200 && $(status ready) == 200 && $(status auth/me) == 401 ]]; then
      return 0
    fi
    sleep 5
  done
  return 1
}

select_release "$candidate"
"${stack[@]}" --profile release config --quiet
"${stack[@]}" pull api traefik
"${stack[@]}" run --rm --no-deps api node -e \
  'if (!/^[0-9a-f]{64}$/i.test(process.env.JWT_ACCESS_SECRET)) process.exit(1)'
"${stack[@]}" run --rm migrate

if activate; then
  printf '%s\n' "$candidate" > current.next
  mv -f current.next current
  echo "Production probes passed for $candidate"
else
  echo "Release failed HTTPS checks or container startup" >&2
  if [[ -s current ]]; then
    select_release "$(cat current)"
    echo "Restoring the previous release" >&2
    activate || echo "Recovery failed. Operator intervention required." >&2
  fi
  exit 1
fi
