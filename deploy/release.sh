#!/usr/bin/env bash
set -euo pipefail
export API_IMAGE
API_IMAGE=$(cat "$(dirname "${BASH_SOURCE[0]}")/image")
docker compose up -d api traefik
