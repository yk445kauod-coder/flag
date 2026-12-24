#!/usr/bin/env bash
# Publishes this repository's app as a Hugging Face Space (free, no card).
#
#   HF_TOKEN=hf_xxx bash openbot/deploy/huggingface/publish.sh <user>/<space>
#
# The Space builds `openbot/Dockerfile`, so the Space's repository root has to be `openbot/` rather
# than the repository root. This copies that directory to a scratch tree, puts the Space's README
# (with the `sdk: docker` / `app_port: 7860` frontmatter) at its root, and force-pushes it.
set -euo pipefail

target="${1:-}"
if [ -z "$target" ] || [ "${target#*/}" = "$target" ]; then
  echo "usage: HF_TOKEN=hf_xxx bash $0 <user>/<space>" >&2
  exit 1
fi
if [ -z "${HF_TOKEN:-}" ]; then
  echo "HF_TOKEN is not set. Create a write token at https://huggingface.co/settings/tokens" >&2
  exit 1
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
openbot="$(cd "$here/../.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

echo "copying $openbot to $scratch"
# The build context only. Everything the image needs is inside openbot/; the ignored paths are either
# reinstalled inside the image or too large to push.
tar -C "$openbot" -cf - \
  --exclude=node_modules --exclude=dist --exclude=.env --exclude='*.log' \
  --exclude=.git --exclude=deploy \
  . | tar -C "$scratch" -xf -

cp "$here/README.md" "$scratch/README.md"

# The Space's runtime is unprivileged, so it gets its own Dockerfile rather than the repository's.
cp "$here/Dockerfile" "$scratch/Dockerfile"

cd "$scratch"
git init -q
git checkout -q -b main
git add -A
git -c user.name="Yono deploy" -c user.email="deploy@localhost" \
  commit -q -m "Deploy Yono to Hugging Face Spaces"
git push -q --force "https://user:${HF_TOKEN}@huggingface.co/spaces/${target}" main

echo
echo "Pushed to https://huggingface.co/spaces/${target}"
echo "Now set the variables listed in deploy/huggingface/README.md (Settings → Variables and secrets)."
