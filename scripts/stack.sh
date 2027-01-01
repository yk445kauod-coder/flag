#!/usr/bin/env bash
#
# Flag on a machine with no Docker daemon.
#
# `flag-up.sh` and `openbot/scripts/start.sh` both expect a Docker daemon to own Postgres, the Bot
# computer and the containers around them. On a plain Linux box without one — a CI runner, a
# sandbox, a spare laptop — the same four parts are already installable, so this starts them as
# ordinary processes instead: the system Postgres, the model server, the computer, the API and the
# static proxy in front of it.
#
#   ./scripts/stack.sh up       start whatever is not already answering
#   ./scripts/stack.sh down     stop what this script started
#   ./scripts/stack.sh status   what is answering right now
#
# Safe to rerun: a service that answers is left alone, and the only processes stopped are the ones
# recorded in runtime/pid/ — never a port holder this script did not launch.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
root="$here/openbot"
runtime="$here/runtime"
logs="$runtime/logs"
pids="$runtime/pid"
BUN=${BUN:-bun}
API_PORT=${FLAG_API_PORT:-12002}
mkdir -p "$logs" "$pids"

[ -f "$root/.env" ] || { echo "openbot/.env is missing: cp openbot/.env.example openbot/.env" >&2; exit 1; }
command -v "$BUN" >/dev/null || { echo "$BUN is not on PATH: https://bun.sh" >&2; exit 1; }

# The environment wins over .env, which wins over the default — the order every other Flag script
# uses. From the last matching line, because .env documents overrides by repeating a key.
setting() {
  local name="$1" fallback="$2" value="${!1:-}"
  if [ -z "$value" ]; then
    value="$(grep -E "^$name=" "$root/.env" | tail -1 | cut -d= -f2- | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/" || true)"
  fi
  printf '%s' "${value:-$fallback}"
}

DATABASE_URL="$(setting DATABASE_URL "postgres://openbot:openbot@localhost:5432/openbot")"
COMPUTER_PORT="$(setting COMPUTER_PORT 4100)"
COMPUTER_TOKEN="$(setting COMPUTER_TOKEN "")"
BOT_MODEL="$(setting BOT_MODEL qwen3:0.6b)"
OLLAMA_URL="$(setting OLLAMA_URL "http://127.0.0.1:11434")"

db_user() { printf '%s' "$DATABASE_URL" | sed -E 's#^postgres(ql)?://([^:@/]*).*#\2#'; }
db_password() { printf '%s' "$DATABASE_URL" | sed -E 's#^postgres(ql)?://[^:@/]*(:([^@]*))?@.*#\3#'; }
db_name() { printf '%s' "$DATABASE_URL" | sed -E 's#.*/([^/?]+).*#\1#'; }

answers() { curl -fsS --max-time 3 "$1" >/dev/null 2>&1; }
wait_for() {
  local url="$1" name="$2" tries="${3:-40}"
  for _ in $(seq 1 "$tries"); do
    answers "$url" && { printf '  %-10s ready\n' "$name"; return 0; }
    sleep 1
  done
  printf '  %-10s did not answer at %s — log: %s/%s.log\n' "$name" "$url" "$logs" "$name" >&2
  return 1
}

# Start one background process and remember the pid. `nohup` so it survives the shell that ran this.
start() {
  local name="$1" dir="$2"; shift 2
  ( cd "$dir" && nohup "$@" >"$logs/$name.log" 2>&1 & echo $! >"$pids/$name" )
}

stop() {
  local name="$1" pid
  [ -r "$pids/$name" ] || return 0
  pid="$(cat "$pids/$name")"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    kill -9 "$pid" 2>/dev/null || true
    printf '  %-10s stopped\n' "$name"
  fi
  rm -f "$pids/$name"
}

# Postgres is not started by this script (it is a system service and needs root), but it is created
# and migrated here: an install whose database predates a migration looks exactly like a broken app.
postgres() {
  if ! pg_isready -q -h 127.0.0.1 -p 5432 2>/dev/null; then
    local version
    version="$(ls /usr/lib/postgresql 2>/dev/null | sort -n | tail -1)"
    [ -n "$version" ] || { echo "Postgres is not installed." >&2; return 1; }
    sudo -n pg_ctlcluster "$version" main start >/dev/null 2>&1 || true
    for _ in $(seq 1 30); do pg_isready -q -h 127.0.0.1 -p 5432 2>/dev/null && break; sleep 1; done
    pg_isready -q -h 127.0.0.1 -p 5432 2>/dev/null || { echo "Postgres did not start." >&2; return 1; }
  fi
  printf '  %-10s ready\n' postgres

  local user password name
  user="$(db_user)"; password="$(db_password)"; name="$(db_name)"
  sudo -n -u postgres psql -tAc "select 1 from pg_roles where rolname='$user'" 2>/dev/null | grep -q 1 \
    || sudo -n -u postgres psql -qc "CREATE ROLE $user LOGIN PASSWORD '$password' SUPERUSER" >/dev/null
  sudo -n -u postgres psql -tAc "select 1 from pg_database where datname='$name'" 2>/dev/null | grep -q 1 \
    || sudo -n -u postgres psql -qc "CREATE DATABASE $name OWNER $user" >/dev/null
  # Memory stores embeddings. The extension is not in Debian's packages, so it is built from
  # source; see docs/running-for-free.md, "Memory without the licence".
  psql "$DATABASE_URL" -qc "CREATE EXTENSION IF NOT EXISTS vector" >/dev/null 2>&1 \
    || echo "  pgvector is missing: build it from source, or memory tables will not migrate." >&2
  ( cd "$root/server" && "$BUN" --env-file=../.env scripts/migrate.ts >"$logs/migrate.log" 2>&1 ) \
    || { echo "  migrations failed — see $logs/migrate.log" >&2; return 1; }
  printf '  %-10s migrated\n' schema
}

up() {
  echo "Flag, without Docker"
  postgres

  # The model. Ollama speaks the OpenAI API on the address .env already points OPENAI_BASE_URL at,
  # which is what makes the model layer free: no key, no account, no egress.
  local ollama_bin
  ollama_bin="$(command -v ollama || true)"
  if ! answers "$OLLAMA_URL/api/version"; then
    [ -n "$ollama_bin" ] || { echo "  ollama is not installed: https://ollama.com/download" >&2; return 1; }
    start ollama "$here" env OLLAMA_HOST=127.0.0.1:11434 "$ollama_bin" serve
    wait_for "$OLLAMA_URL/api/version" ollama 30
  else
    printf '  %-10s ready\n' ollama
  fi
  if [ -n "$ollama_bin" ] && ! "$ollama_bin" list 2>/dev/null | awk '{print $1}' | grep -qx "$BOT_MODEL"; then
    echo "  pulling $BOT_MODEL"
    "$ollama_bin" pull "$BOT_MODEL" >"$logs/model-pull.log" 2>&1 \
      || { echo "  pull failed — see $logs/model-pull.log" >&2; return 1; }
  fi
  printf '  %-10s %s\n' model "$BOT_MODEL"

  [ -n "$COMPUTER_TOKEN" ] || { echo "  COMPUTER_TOKEN is empty in openbot/.env; the computer refuses to start without it." >&2; return 1; }
  if ! answers "http://127.0.0.1:$COMPUTER_PORT/health"; then
    start computer "$root/agent-computer" env PORT="$COMPUTER_PORT" COMPUTER_TOKEN="$COMPUTER_TOKEN" PROFILES_DIR="$runtime/profiles" "$BUN" src/index.ts
    wait_for "http://127.0.0.1:$COMPUTER_PORT/health" computer 60
  else
    printf '  %-10s ready\n' computer
  fi

  if ! answers "http://127.0.0.1:$API_PORT/api/me"; then
    start server "$root/server" env SERVER_PORT="$API_PORT" PORT="$API_PORT" "$BUN" --env-file=../.env src/index.ts
    wait_for "http://127.0.0.1:$API_PORT/api/me" server 60
  else
    printf '  %-10s ready\n' server
  fi

  [ -f "$root/app/dist/index.html" ] || {
    echo "  the app is not built: (cd openbot/app && bun run build)" >&2
    return 1
  }
  if ! answers "http://127.0.0.1:12000/"; then
    start app "$here" "$BUN" serve-flag.ts
    wait_for "http://127.0.0.1:12000/" app 30
  else
    printf '  %-10s ready\n' app
  fi

  cat <<EOF

Flag is on http://localhost:12000 (and :12001, the second port the phone reaches it on).
Logs: $logs
Stop it: ./scripts/stack.sh down
EOF
}

down() {
  echo "Stopping what this script started"
  for name in app server computer ollama; do stop "$name"; done
}

status() {
  local row
  for row in "postgres:5432:tcp" "ollama:$OLLAMA_URL/api/version:url" \
             "computer:http://127.0.0.1:$COMPUTER_PORT/health:url" \
             "server:http://127.0.0.1:$API_PORT/api/me:url" "app:http://127.0.0.1:12000/:url"; do
    local name="${row%%:*}" rest="${row#*:}"
    local target="${rest%:*}" kind="${rest##*:}"
    if [ "$kind" = url ]; then
      answers "$target" && printf '  %-10s up\n' "$name" || printf '  %-10s down\n' "$name"
    else
      pg_isready -q -h 127.0.0.1 -p "$target" 2>/dev/null && printf '  %-10s up\n' "$name" \
        || printf '  %-10s down\n' "$name"
    fi
  done
}

case "${1:-up}" in
  up) up ;;
  down) down ;;
  status) status ;;
  *) echo "usage: $0 up|down|status" >&2; exit 2 ;;
esac
