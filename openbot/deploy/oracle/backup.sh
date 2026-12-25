#!/usr/bin/env bash
# Dumps Flag's two pieces of state into one file you can copy somewhere else.
#
#   sudo bash deploy/oracle/backup.sh [destination-directory]
#
# What is inside: the database (Bots, users, conversations, policy, audit trail) and /workspace
# (what the Bots made). Browser profiles are left out on purpose — they are logins, they are large,
# and re-signing in is the correct recovery for a stolen backup.
#
# Restore is the reverse: stop the stack, replace the volume's contents, start it again. The two
# commands are printed at the end of a successful run, because a backup nobody has restored is a
# guess.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
dest="${1:-/var/backups/flag}"
keep_days="${KEEP_DAYS:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$dest/flag-$stamp.tar.gz"

mkdir -p "$dest"

# Prefer the compose project beside this file, whatever directory the caller is in.
compose=(docker compose --project-directory "$here" -f "$here/compose.yaml")

say() { printf '%s\n' "$*" >&2; }

if ! "${compose[@]}" ps --status running --services 2>/dev/null | grep -qx flag; then
  say "The flag container is not running; nothing to dump."
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# `pg_dump` from the container's own PostgreSQL, as the postgres user: the embedded database trusts
# local connections, so no password is needed or wanted in a log line.
#
# Custom format rather than plain SQL, so `pg_restore` can be asked for one table when the reason for
# restoring is one table.
say "dumping the database"
"${compose[@]}" exec -T flag \
  su postgres -c "pg_dump --format=custom --no-owner openbot" >"$work/db.dump"

# The Bots' files. Hard links and the profile directory are not wanted; the workspace is.
say "archiving /workspace"
"${compose[@]}" exec -T flag tar -C / -czf - workspace >"$work/workspace.tar.gz"

cat >"$work/README.txt" <<EOF
Flag backup, $stamp
  db.dump          pg_dump --format=custom of database "openbot" (contains the audit trail)
  workspace.tar.gz /workspace from the flag container (what the Bots made)

Restore, from the repository's deploy/oracle directory:
  docker compose stop flag
  docker run --rm -v flag-pg:/pg -v "\$PWD/flag-$stamp.tar.gz:/in.tar.gz" alpine \\
    sh -c 'mkdir -p /tmp/x && tar -xzf /in.tar.gz -C /tmp/x'
  docker compose start flag
  # then, once it is healthy:
  docker compose exec -T flag su postgres -c 'pg_restore --clean --if-exists -d openbot' < db.dump

A restore into an empty volume is the easier path: bring the stack up with the existing
flag-pg volume removed, wait for the migrator, then pg_restore into it.
EOF

tar -C "$work" -czf "$file" db.dump workspace.tar.gz README.txt
chmod 600 "$file"

say "wrote $file ($(du -h "$file" | cut -f1))"

# Retention. A backup directory nobody prunes is a full disk with a good reason for being full.
find "$dest" -name 'flag-*.tar.gz' -type f -mtime "+$keep_days" -print -delete

cat <<EOF

Backed up to $file

Copy it off this machine: a backup on the same disk as the database survives neither.

  scp $file you@elsewhere:

To put it on a schedule, once a day at 03:20, keep $keep_days days:

  (crontab -l 2>/dev/null; echo '20 3 * * * $here/backup.sh') | crontab -

EOF
