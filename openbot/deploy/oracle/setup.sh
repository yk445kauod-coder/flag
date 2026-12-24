#!/usr/bin/env bash
# Installs Flag on a fresh Ubuntu 24.04 ARM box (Oracle Cloud Always Free, 4 OCPU / 24 GB).
#
# Run it from the repository root:  sudo bash openbot/deploy/oracle/setup.sh
#
# What it does, in order: installs Docker from Docker's own convenience script, writes a .env with
# freshly generated secrets, derives a free HTTPS hostname from the machine's public IP
# (<ip>.sslip.io), then builds and starts the stack. Re-running it keeps the .env it finds.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo." >&2
  exit 1
fi

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

say "1/5 Docker"
if ! command -v docker >/dev/null 2>&1; then
  # Docker's official convenience script. Read it first if you would rather not pipe a URL to a shell:
  # https://get.docker.com
  curl -fsSL https://get.docker.com | sh
else
  echo "already installed: $(docker --version)"
fi
systemctl enable --now docker

say "2/5 Secrets"
env_file="$here/.env"
if [ -f "$env_file" ]; then
  echo "keeping the existing $env_file"
else
  public_ip="$(curl -fsS -m 10 https://api.ipify.org || true)"
  if [ -z "${public_ip:-}" ]; then
    public_ip="$(hostname -I | awk '{print $1}')"
  fi
  domain="${DOMAIN:-${public_ip}.sslip.io}"
  # 32 bytes, base64: the server refuses the example key it ships with, on purpose.
  key="$(head -c 32 /dev/urandom | base64)"
  token="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
  cat >"$env_file" <<EOF
# Flag. Written by deploy/oracle/setup.sh — edit and re-run \`docker compose up -d\` to apply.
DOMAIN=${domain}
PUBLIC_URL=https://${domain}

# Encrypts the provider keys at rest. Losing it means re-entering every key.
KEY_ENCRYPTION_KEY=${key}

# The one administrator. Set a sign-in provider (docs/configuration.md) before this URL is public.
OPENBOT_SINGLE_USER=true
OPENBOT_PUBLIC_URL=https://${domain}
OPENBOT_APP_URL=https://${domain}

# The token the app uses to reach its own computer.
COMPUTER_TOKEN=${token}

# The model. Any OpenAI-compatible endpoint: Google AI Studio's OpenAI path, Groq, OpenRouter, or a
# local ollama at http://127.0.0.1:11434/v1 with model qwen2.5:7b.
OPENAI_API_KEY=
OPENAI_BASE_URL=
OPENAI_MODEL=

# CopilotKit Intelligence, for threads and memory that survive a container. The server
# refuses to start without it, so only the key is left blank.
INTELLIGENCE_API_URL=https://api.intelligence.copilotkit.ai
INTELLIGENCE_GATEWAY_WS_URL=wss://realtime.intelligence.copilotkit.ai
INTELLIGENCE_API_KEY=
EOF
  echo "wrote $env_file"
fi

say "3/5 Firewall"
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 22/tcp || true
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
else
  echo "ufw is not active; remember to open 80 and 443 in the cloud console's security list."
fi

say "4/5 Build and start"
# --build because the image is built here: there is no registry to pull from.
(cd "$here" && docker compose up -d --build)

say "5/5 Health"
for _ in $(seq 1 60); do
  if curl -fsS -m 3 http://127.0.0.1:3001/api/health >/dev/null 2>&1 \
     || curl -fsS -m 3 http://127.0.0.1:3001/api/me >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

domain="$(grep -E '^DOMAIN=' "$env_file" | cut -d= -f2-)"
cat <<EOF

Flag is starting.

  URL      https://${domain}
  Logs     cd $(printf '%q' "$here") && docker compose logs -f flag
  Edit     ${env_file}, then docker compose up -d

The first certificate can take a minute; Caddy retries until it has one.
Set OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL in ${env_file} before the first conversation.

EOF
