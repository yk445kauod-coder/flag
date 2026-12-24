#!/bin/bash
# Runs Yono's three processes for a platform that starts one container as an unprivileged user, which
# is what a Hugging Face Space does. The repository's own image uses s6 for this, and s6 needs root
# to drop each service to a different user; here everything runs as the same uid, so a shell is
# enough.
#
# The trade is real and worth naming: one user means the browser, the shell a Bot drives and the API
# that holds the database credentials share a skin. That is acceptable on a Space holding one person's
# work and not acceptable for a shared deployment — use the s6 image, on a host that gives you root,
# for that.
set -euo pipefail

export AGENT_COMPUTER_URL=http://127.0.0.1:4100
export WORKSPACE_DIR=/workspace
export PROFILES_DIR=/profiles
export NODE_ENV=production
export PORT="${PORT:-7860}"
export OPENBOT_HOST="${OPENBOT_HOST:-0.0.0.0}"
# The token the API uses to reach the computer next to it. Generated per boot when the platform has
# none: it never leaves the container, and a Space's environment is not the place to keep a constant.
if [ -z "${COMPUTER_TOKEN:-}" ]; then
  COMPUTER_TOKEN="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
  export COMPUTER_TOKEN
fi

echo "yono: migrating"
cd /app/server
# A managed database has one replica and no release process of its own, so the migration runs here and
# a failure stops the container instead of serving a half-migrated schema.
/usr/local/bin/bun scripts/migrate.ts

echo "yono: starting"
/usr/local/bin/bun /app/shim/gemini-shim.ts &
shim=$!
(cd /app/agent-computer && PORT=4100 exec /usr/local/bin/bun src/index.ts) &
computer=$!
(cd /app/server && exec /usr/local/bin/bun src/index.ts) &
api=$!

# A container that keeps answering while the process behind it is dead is worse than one that
# restarts: the platform watches this shell, so the first death takes the whole thing down.
wait -n "$shim" "$computer" "$api"
echo "yono: a process exited; stopping" >&2
kill -TERM "$shim" "$computer" "$api" 2>/dev/null || true
wait
