#!/usr/bin/env bash
# Installs Flag on a fresh Ubuntu 24.04 ARM box (Oracle Cloud Always Free, 4 OCPU / 24 GB), or on any
# machine that runs Docker.
#
#   sudo bash deploy/oracle/setup.sh --private            # only this machine and a tunnel reach it
#   sudo bash deploy/oracle/setup.sh --public --domain example.com
#   sudo bash deploy/oracle/setup.sh --private --local-model
#
# --private publishes the app on 127.0.0.1 and nothing else, which is what a tunnel needs:
#   tailscale serve --bg 3001    → https://<node>.<tailnet>.ts.net with a real certificate
#   cloudflared tunnel --url http://127.0.0.1:3001
#   ssh -L 3001:127.0.0.1:3001 …  → on the client, from anywhere
# It is also the only mode with no third-party account at all, because a single administrator with
# no sign-in is only honest on an address no one else can reach.
#
# --public puts Caddy in front on 80/443 and issues a Let's Encrypt certificate for --domain, or for
# <public-ip>.sslip.io if none is given. It requires a sign-in provider: a public address with
# OPENBOT_SINGLE_USER is refused by the server at boot, on purpose (server/src/config.ts).
#
# WHAT STILL NEEDS SOMETHING FROM SOMEBODY
#
#   INTELLIGENCE_API_KEY   the agent runtime. The server exits without it. This is the one part of
#                          Flag that is not free, and the script stops here rather than starting a
#                          container that restarts forever. Put a key in the environment before
#                          running, or in .env afterwards and start the stack yourself.
#   --public              a Google/Microsoft/Okta sign-in client. Free, no card.
#
# Everything else — the VM, PostgreSQL, Chromium, the certificate, and with --local-model the model
# itself — costs nothing.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

mode=""
domain=""
local_model=0
for arg in "$@"; do
  case "$arg" in
    --private) mode="private" ;;
    --public) mode="public" ;;
    --local-model) local_model=1 ;;
    --domain=*) domain="${arg#--domain=}" ;;
    --domain) echo "--domain needs a value: --domain=example.com" >&2; exit 2 ;;
    -h|--help)
      sed -n '2,30p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done
if [ -n "${DOMAIN:-}" ] && [ -z "$domain" ]; then domain="$DOMAIN"; fi

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo." >&2
  exit 1
fi

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

env_file="$here/.env"
# The mode is remembered, so a second run with no flags does what the first one did.
if [ -z "$mode" ] && [ -f "$env_file" ]; then
  mode="$(sed -n 's/^DEPLOY_MODE=//p' "$env_file" | head -1)"
fi
[ -n "$mode" ] || mode="public"

say "1/6 Docker"
if ! command -v docker >/dev/null 2>&1; then
  # Docker's official convenience script. Read it first if you would rather not pipe a URL to a shell:
  # https://get.docker.com
  curl -fsSL https://get.docker.com | sh
else
  echo "already installed: $(docker --version)"
fi
# Enabled, not just started: this plus `restart: unless-stopped` on each service is what brings the
# stack back after a reboot with nobody logged in.
systemctl enable --now docker

say "2/6 Secrets"
# 32 bytes, base64: the server refuses the example key it ships with, on purpose.
if [ -f "$env_file" ]; then
  echo "keeping the existing $env_file"
else
  key="$(head -c 32 /dev/urandom | base64)"
  token="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
  cat >"$env_file" <<EOF
# Flag. Written by deploy/oracle/setup.sh — edit, then re-run it to apply.
DEPLOY_MODE=$mode

# Encrypts the provider keys at rest. Losing it means re-entering every key.
KEY_ENCRYPTION_KEY=$key

# The token the app uses to reach its own computer.
COMPUTER_TOKEN=$token

# ---- The agent runtime. Required; the server exits without it. ----
INTELLIGENCE_API_URL=https://api.intelligence.copilotkit.ai
INTELLIGENCE_GATEWAY_WS_URL=wss://realtime.intelligence.copilotkit.ai
INTELLIGENCE_API_KEY=${INTELLIGENCE_API_KEY:-}

# ---- The model. Any OpenAI-compatible endpoint, or the local one from --local-model. ----
OPENAI_API_KEY=${OPENAI_API_KEY:-}
OPENAI_BASE_URL=${OPENAI_BASE_URL:-}
BOT_MODEL=${BOT_MODEL:-}
AGENT_BOT_MODEL=${AGENT_BOT_MODEL:-}

# ---- Sign-in. Required in --public mode; see deploy/README.md. ----
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=
INITIAL_ADMIN_EMAILS=
EOF
  echo "wrote $env_file"
  chmod 600 "$env_file"
fi

# Record the mode of this run, whichever .env we ended up with.
if [ -f "$env_file" ]; then
  if grep -q '^DEPLOY_MODE=' "$env_file"; then
    sed -i "s/^DEPLOY_MODE=.*/DEPLOY_MODE=$mode/" "$env_file"
  else
    printf 'DEPLOY_MODE=%s\n' "$mode" >>"$env_file"
  fi
fi

say "3/6 Address"
if [ "$mode" = "public" ]; then
  if [ -z "$domain" ]; then
    public_ip="$(curl -fsS -m 10 https://api.ipify.org || true)"
    [ -n "${public_ip:-}" ] || public_ip="$(hostname -I | awk '{print $1}')"
    domain="${public_ip}.sslip.io"
  fi
  public_url="https://${domain}"
  extra_compose=(-f "$here/compose.yaml" --profile public)
else
  public_url="http://127.0.0.1:3001"
  extra_compose=(-f "$here/compose.yaml" -f "$here/compose.tunnel.yaml")
fi
if [ "$local_model" = 1 ]; then
  extra_compose+=(--profile local-model)
fi

# The two values the compose file reads through its own interpolation.
upsert() {
  local name="$1" value="$2"
  if grep -q "^${name}=" "$env_file"; then
    # `/` in a URL would end sed's pattern, so use a character the values do not contain.
    VALUE="$value" perl -i -pe "s|^${name}=.*|${name}=\$ENV{VALUE}|" "$env_file"
  else
    printf '%s=%s\n' "$name" "$value" >>"$env_file"
  fi
}
upsert DOMAIN "$([ "$mode" = public ] && echo "$domain" || echo "127.0.0.1")"
upsert PUBLIC_URL "$public_url"
upsert OPENBOT_PUBLIC_URL "$public_url"
upsert OPENBOT_APP_URL "$public_url"

if [ "$mode" = "private" ]; then
  upsert OPENBOT_SINGLE_USER true
  upsert BETTER_AUTH_SECRET ""
  upsert BETTER_AUTH_URL ""
else
  upsert OPENBOT_SINGLE_USER ""
done

if [ "$local_model" = 1 ]; then
  upsert OPENAI_API_KEY ollama
  upsert OPENAI_BASE_URL "http://ollama:11434/v1"
  upsert BOT_MODEL "${BOT_MODEL:-qwen3:0.6b}"
  upsert AGENT_BOT_MODEL "${AGENT_BOT_MODEL:-qwen3:0.6b}"
fi

say "4/6 What is still missing"
missing=0
value_of() { sed -n "s/^$1=//p" "$env_file" | head -1; }

if [ -z "$(value_of INTELLIGENCE_API_KEY)" ]; then
  missing=1
  cat >&2 <<'EOF'
INTELLIGENCE_API_KEY is empty.

  The agent runtime is the one layer of Flag that is not free. The server refuses to start
  without this key, so this script stops here instead of starting a container that would
  restart forever.

  Set it and run this script again:

    sudo INTELLIGENCE_API_KEY=… bash deploy/oracle/setup.sh --private

  or put it in .env and start the stack yourself:

    cd deploy/oracle && docker compose up -d --build
EOF
fi

if [ "$mode" = "public" ]; then
  if [ -z "$(value_of GOOGLE_OAUTH_CLIENT_ID)" ] || [ -z "$(value_of BETTER_AUTH_SECRET)" ] \
     || [ -z "$(value_of INITIAL_ADMIN_EMAILS)" ]; then
    missing=1
    cat >&2 <<EOF
Sign-in is not configured, and $public_url is on the public internet.

  OPENBOT_SINGLE_USER admits every request as one administrator with no sign-in, so the server
  refuses it beside a public address (server/src/config.ts). Fill these in $env_file and run
  this script again:

    GOOGLE_OAUTH_CLIENT_ID=…            # console.cloud.google.com → Credentials → OAuth client
    GOOGLE_OAUTH_CLIENT_SECRET=…        #   authorised redirect: $public_url/api/auth/callback/google
    BETTER_AUTH_SECRET=$(head -c 32 /dev/urandom | base64)
    BETTER_AUTH_URL=$public_url
    INITIAL_ADMIN_EMAILS=you@example.com   # the role is written from this and nothing else

  Or install with --private, which serves on loopback only and needs no sign-in.
EOF
  fi
fi

if [ "$missing" = 1 ]; then
  die "Stopped before starting anything. $env_file is written and keeps what you add to it."
fi

say "5/6 Firewall"
if [ "$mode" = "public" ]; then
  if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow 22/tcp || true
    ufw allow 80/tcp || true
    ufw allow 443/tcp || true
  else
    echo "ufw is not active; open 80 and 443 in the cloud console's security list."
  fi
else
  echo "private mode: no ports are opened."
fi

say "6/6 Build and start"
(cd "$here" && docker compose "${extra_compose[@]}" up -d --build)

# Inside the container, so this is the same question the image's own HEALTHCHECK asks and it works
# in both modes.
for _ in $(seq 1 90); do
  if (cd "$here" && docker compose exec -T flag bun -e \
      'const r = await fetch("http://127.0.0.1:3001/health"); process.exit(r.ok ? 0 : 1)') \
      >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

cat <<EOF

Flag is starting.

  URL      $public_url
  Mode     $mode$([ "$local_model" = 1 ] && echo ", local model")
  Logs     cd $here && docker compose logs -f flag
  Edit     $env_file, then re-run this script
  Backup   sudo bash $here/backup.sh
  Update   sudo bash $here/update.sh

$( [ "$mode" = public ] \
   && echo "The first certificate can take a minute; Caddy retries until it has one." \
   || echo "Nothing listens on a public port. Reach it with: tailscale serve --bg 3001" )

EOF
