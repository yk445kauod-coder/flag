# Yono on a free, permanent server

The sandbox this was built in is temporary. Everything below puts the same app somewhere that keeps
running after this machine is gone, at no cost.

Three things have to live somewhere: **the app** (server + browser + desktop), **the database**, and
**the model**. Each has a free answer, and they are not all from the same place.

## The two real options

| | Oracle Cloud **Always Free** | Hugging Face **Spaces** + **Neon** |
| --- | --- | --- |
| Cost | $0 forever | $0 forever |
| Card needed | **Yes** — identity check only, temporary hold, never charged | **No** |
| Runs | The whole thing: app, Postgres, Chromium, the desktop | The app only; database at Neon |
| Always on | **Yes**, 24/7 | Sleeps after 48h idle, wakes in ~1 min on the first visit |
| RAM / CPU | 4 ARM cores, 24 GB (Ampere A1) | 2 vCPU, 16 GB |
| Disk | 200 GB, yours to keep | 50 GB, **erased on restart** |
| Effort | ~30 min, some Linux | ~15 min, mostly clicking |

Pick Oracle if you can put a card on the account for verification — it is the only free option that
is a real always-on server. Pick Spaces if you cannot; the app will be asleep until someone opens the
link, which for "show it to somebody" is not a problem, and `../.github/workflows/keep-awake.yml`
pings it every twenty minutes so it never actually sleeps.

**No card means Path B.** Hugging Face, Neon and GitHub all sign up with an email address.

One detail that decides how Path B is built: a Space runs its container as **user ID 1000, never
root**. The repository's own image supervises itself with s6, which needs root, so the Space gets
`deploy/huggingface/Dockerfile` instead — the same app, three processes started by one shell, no
embedded database and no `sudo`. Use the repository's `Dockerfile` on any host where you have root.

## What is free and needs no key at all

Nothing hosted. An agent is a model plus tools, and every hosted model wants a token. The two honest
choices:

- **A free key** — Google AI Studio, Groq, OpenRouter's `:free` models, Cerebras. Sign-up only, no
  card, generous free limits. This is what the app expects and what runs well.
- **A local model** — `ollama` on the Oracle box, e.g. `qwen2.5:7b` (~4.5 GB, 3–6 tokens/sec on 4 ARM
  cores). No account anywhere, and slow enough that it feels like a demo rather than an employee. On
  Spaces (2 vCPU, no GPU) it is slower still.

## Path A — Oracle Always Free

`deploy/oracle/` has a compose file, a Caddyfile for automatic HTTPS, and `setup.sh` which does the
whole install on a fresh Ubuntu ARM VM.

1. Sign up at <https://www.oracle.com/cloud/free/>. Choose a home region near you; the free ARM
   capacity is uneven between regions and you may have to retry "out of host capacity".
2. Create an instance: **Ampere A1, 4 OCPUs, 24 GB**, image **Ubuntu 24.04 (aarch64)**. Add your SSH
   key. Note the public IP.
3. In the VCN's security list open **80** and **443** (and 22 if it is not already).
4. On the box:

   ```bash
   git clone <your repo> yono && cd yono
   sudo bash openbot/deploy/oracle/setup.sh
   ```

5. It prints the URL. There is no domain to buy: `sslip.io` resolves `80.225.1.2.sslip.io` to that IP
   and Caddy gets a real Let's Encrypt certificate for it. A real domain works too — put it in
   `DOMAIN` and point an A record at the IP.

## Path B — Hugging Face Spaces + Neon

1. **Database**: create a free project at <https://neon.com> (no card, no expiry), copy the
   `postgresql://...?sslmode=require` connection string.
2. **Space**: <https://huggingface.co/new-space> → SDK **Docker** → blank. Then, from a checkout:

   ```bash
   export HF_TOKEN=hf_...   # write token: https://huggingface.co/settings/tokens
   bash openbot/deploy/huggingface/publish.sh <your-user>/<space-name>
   ```

   The script copies `openbot/` to a scratch repository, puts the Space README and the unprivileged
   `Dockerfile` at its root, and force-pushes. Re-run it after any change.

3. **Variables** (Space → Settings → Variables and secrets):
   - `PORT=7860`
   - `DATABASE_URL=postgresql://…` (the Neon string)
   - `OPENBOT_PUBLIC_URL=https://<user>-<space>.hf.space`
   - `OPENBOT_SINGLE_USER=true` — or set a sign-in provider before anyone else has the link
   - `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` — your free key and its endpoint
   - `COMPUTER_TOKEN` — any long random string (generated per boot if you leave it out)
   - `KEY_ENCRYPTION_KEY` — 32 random bytes, base64
4. The Space builds and serves on one port; the SPA and the API share an origin, which the server
   requires.

Caveat worth knowing before you rely on it: the Space's disk is wiped when it restarts, so the
workspace and browser profiles reset. The database is at Neon, so conversations and memory survive.

**Keeping it awake.** A free Space sleeps after 48 hours without traffic. Copy
`.github/workflows/keep-awake.yml` into the repository you push, set the `YONO_URL` repository
variable to the Space's address, and a scheduled ping every twenty minutes keeps the timer from
running out. Public repositories spend no Actions minutes on it.

## What to keep off the free tiers

`OPENBOT_SINGLE_USER=true` means every request is one administrator. On a public Space or a public
IP that is anyone who finds the link. Set a sign-in provider (`GOOGLE_OAUTH_*` and friends, see
`docs/configuration.md`) before the URL goes anywhere.
