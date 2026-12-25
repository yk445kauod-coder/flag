#!/bin/sh
# Migrations, for the embedded database only.
#
# An external database is somebody else's release process: two replicas starting together would
# race, and a failed migration should stop a deploy rather than leave a half-migrated database
# serving. An embedded one has exactly one process and no deploy pipeline, so doing it here is the
# difference between the container working and the operator reading a runbook.
set -eu
[ "${EMBEDDED_POSTGRES:-off}" = "on" ] || exit 0

# Wait until it answers. s6 starts a longrun service when the process exists, not when PostgreSQL is
# ready: the oneshot beside it then connects during crash recovery or cluster creation and is
# refused with `57P03 the database system is starting up`, which fails the migration and takes the
# API down with it. It only happens on a cold volume — the state every deployment starts in, and the
# state a restart after `docker compose down` can return to.
#
# `pg_isready` rather than a TCP probe: a socket that accepts is not a database that answers.
ready=/usr/lib/postgresql/16/bin/pg_isready
waited=0
until "$ready" -h 127.0.0.1 -p 5432 -q; do
  if [ "$waited" -ge 60 ]; then
    echo "PostgreSQL did not accept connections within 60 seconds; not migrating." >&2
    exit 1
  fi
  sleep 1
  waited=$((waited + 1))
done

cd /app/server
export HOME=/home/apiuser
# `scripts/migrate.ts`, not `drizzle-kit`. The CLI is a development dependency and needs esbuild to
# read its TypeScript config, which `bun install --production` leaves out of this image: asked to
# migrate here it exits 1 without printing why, and the container comes up against an empty database.
exec s6-setuidgid apiuser /usr/local/bin/bun scripts/migrate.ts
