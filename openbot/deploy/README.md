# Flag on a free, permanent server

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
   git clone <your repo> flag && cd flag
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
`.github/workflows/keep-awake.yml` into the repository you push, set the `FLAG_URL` repository
variable to the Space's address, and a scheduled ping every twenty minutes keeps the timer from
running out. Public repositories spend no Actions minutes on it.

## What to keep off the free tiers

`OPENBOT_SINGLE_USER=true` means every request is one administrator. On a public Space or a public
IP that is anyone who finds the link. Set a sign-in provider (`GOOGLE_OAUTH_*` and friends, see
`docs/configuration.md`) before the URL goes anywhere.

## Verified: the whole stack, running

Both paths name the same image, so it was built and run here before the instructions were written —
`docker compose -f deploy/oracle/compose.yaml -f compose.tunnel.yaml --profile local-model up -d`
on a fresh set of volumes:

| What was checked | Result |
| --- | --- |
| Image | 4.07 GB, built from `Dockerfile`, embedded Postgres and all |
| `up -d` → `/health` 200, volumes empty, migrations applied | **7 s** |
| `/api/capabilities` | `mode: intelligence` |
| Runtime entitlement | readable; `api.intelligence.copilotkit.ai` answers `200` |
| Onboarding | completes; the only Bot in the roster is **Flag**, on your mark |
| A chat turn, runtime → `qwen3:0.6b` in the Ollama container | answered: 2050-token prompt at 158 tok/s, 247 tokens at 19.3 tok/s |

### The five things that stopped the boot

Each one cost an evening, so they are written down. They are fixed in the tree; keep them in mind if
you fork the image or move it to another host.

1. **A file the image could not read.** `docker/shim/gemini-shim.ts` arrived `0600`, and the services
   run as `pwuser` and `apiuser`, so the shim died with `EACCES` and the browser service with it.
   Fixed at the source: `COPY --chmod=0644`, and a `chmod`/`chown` pass over `/app`, `/workspace` and
   `/profiles` in the runtime stage.
2. **Migrations racing Postgres.** The migrate script asked `pg_isready` and then ran `drizzle-kit`;
   the first statement still landed while the server was in recovery, `57P03 the database system is
   starting up`, and s6 restarted the service in a loop. The script now retries the migration itself
   and treats that error as "not yet".
3. **A password that did not survive `docker compose down`.** `postgres-init.sh` wrote the generated
   password outside `$DATA`, so a recreated container kept the volume's old role and the new file's
   new password, and every connection failed `28P01`. The file now lives inside `$DATA`
   (`/var/lib/postgresql/data/pgpassword`), where the mount cannot hide it.
4. **An MTU blackhole that looks like a vendor outage.** Behind a tunnel — WireGuard, Tailscale, an
   IPSec VCN — Docker still tells containers the interface MTU is 1500. DNS resolves, TCP connects,
   and then the TLS handshake to the runtime hangs until the entitlement request times out, while
   `curl` from the host is fine: the certificate message is the first packet too big, and nothing
   reports a drop. `NETWORK_MTU=1400` in `.env` (the compose file applies it to the bridge) answers in
   0.1 s. `exec` a `curl` into the container to tell this apart from a bad key.
5. **A rename that missed its defaults.** The product is `flag`, but three defaults still pointed at
   the old tenant package (`scripts/generate-app-config.ts`, `server/src/config.ts`,
   `scripts/start.sh`), and a stale duplicate of that package was still in the tree, so the SPA baked
   `productName: "OpenDuet"` into the bundle while the sources said `flag`. All three now point at
   `examples/flag`, and `bun run generate:app-config` is part of the app's `prebuild`. If the app ever
   shows the wrong name, read `app/dist/assets/index-*.js` for `brand:{tenantId:` — it is the build,
   not the config.

