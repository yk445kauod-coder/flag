#!/usr/bin/env bash
# Moves an installed Flag to the code this checkout has now, and puts it back if the new one does
# not come up.
#
#   sudo bash deploy/oracle/update.sh          # git pull, rebuild, restart, verify
#   sudo bash deploy/oracle/update.sh --no-pull
#
# Migrations run themselves: the image's own s6 tree starts `migrate` after PostgreSQL and before
# the API, so a new image applied with `up -d` is migrated during the restart.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
pull=1
[ "${1:-}" = "--no-pull" ] && pull=0

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

compose=(docker compose --project-directory "$here" -f "$here/compose.yaml")

say "1/4 Record what is running now"
previous="$(docker inspect --format '{{.Image}}' "$("${compose[@]}" ps -q flag)" 2>/dev/null || true)"
if [ -z "$previous" ]; then
  echo "flag is not running under this compose project; starting it instead." >&2
  previous=""
fi
echo "current image: ${previous:-none}"

if [ "$pull" = 1 ]; then
  say "2/4 git pull"
  git -C "$repo" pull --ff-only
else
  say "2/4 git pull skipped"
fi

say "3/4 Build and restart"
"${compose[@]}" up -d --build

say "4/4 Health"
# Asked inside the container, so this works whether the app is published on a port (tunnel mode) or
# only behind Caddy (public mode).
healthy=0
for _ in $(seq 1 90); do
  if "${compose[@]}" exec -T flag bun -e 'const r = await fetch("http://127.0.0.1:3001/health"); process.exit(r.ok ? 0 : 1)' >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 2
done

if [ "$healthy" = 0 ]; then
  echo
  echo "The new image did not answer /health within three minutes." >&2
  echo "Logs:" >&2
  "${compose[@]}" logs --tail 60 flag >&2 || true
  if [ -n "$previous" ] && docker image inspect "$previous" >/dev/null 2>&1; then
    echo "Rolling back to $previous" >&2
    "${compose[@]}" stop flag >&2 || true
    docker tag "$previous" flag:local
    "${compose[@]}" up -d --no-build >&2 || true
    echo "Rolled back. The previous image is intact; read the logs above before trying again." >&2
  else
    echo "No previous image to roll back to." >&2
  fi
  exit 1
fi

echo "Healthy."
docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
