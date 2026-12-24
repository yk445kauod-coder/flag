#!/usr/bin/env bash
# Runs flag on this machine, and optionally gives it a public HTTPS address for free.
#
#   ./flag-up.sh              start the stack, print the local address
#   ./flag-up.sh --public     start it and open a Cloudflare quick tunnel
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
public=${1:-}

need() { command -v "$1" >/dev/null || { echo "$1 is required: $2" >&2; exit 1; }; }
need docker "https://docs.docker.com/get-docker/"
docker info >/dev/null 2>&1 || { echo "Docker is installed but not running." >&2; exit 1; }

env="$here/openbot/.env"
if [ ! -f "$env" ]; then
  cp "$here/openbot/.env.example" "$env"
  echo "Wrote openbot/.env."
  echo "Set DATABASE_URL and a model key in it, then run this again."
  exit 1
fi

(cd "$here/openbot" && docker compose up -d --build)

for _ in $(seq 1 90); do
  curl -fsS -m 3 http://localhost:12000/api/me >/dev/null 2>&1 && break
  sleep 2
done
echo "flag is on http://localhost:12000"

if [ "$public" = "--public" ]; then
  need cloudflared "https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/"
  echo
  echo "A public address appears below; it is your flag until you stop this."
  exec cloudflared tunnel --url http://localhost:12000
fi
