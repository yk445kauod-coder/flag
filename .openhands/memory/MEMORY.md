# OpenDuet → "Yono" (workspace /workspace/project/openduet)

## Layout & run
- Platform code in `openbot/` (server: Bun + Hono, app: Vite/React, `agent-bot` hand-written
  chat-completions loop, `agent-langgraph`, `agent-mastra`).
- Runtime: tmux sessions `app`, `server`, `dockerd`, `cpk`.
  - server: `cd openbot/server && OPENBOT_HOST=0.0.0.0 bun --env-file=../.env src/index.ts` (:12001)
  - app: `cd openbot/app && OPENBOT_HOST=0.0.0.0 APP_PORT=12000 SERVER_PORT=12001 bun run dev`
- Vite rejects unknown Host headers: set `OPENBOT_ALLOWED_HOSTS=work-1-<id>.prod-runtime.all-hands.dev,...`
  or the public URL returns 403. Vite must bind 0.0.0.0 (`OPENBOT_HOST=0.0.0.0`) or the harness proxy
  gives Bad Gateway.
- Postgres: container `openduet-postgres-1` (user/db `openbot`). Reset = drop/create db + `bun run --cwd server db:migrate`.

## Branding is data-driven (no code edits needed)
- Tenant package dir from `TENANT_PACKAGE_DIR` (`.env`, relative to `openbot/server`).
- Yono package: `openbot/examples/yono/` (`brand.yaml` tenant.id/product_name, `agents.yaml`,
  `channels.yaml`, `model.yaml`, `knowledge.yaml`, `skills.yaml`, optional `theme.css` +
  `agents/` per-file coworkers). Upstream `examples/openduet/` left untouched.
- `bun --env-file=.env scripts/generate-app-config.ts` regenerates
  `app/src/lib/generated/application-config.ts` (productName used all over the UI).
- `app/index.html` `<title>` is hardcoded → change when rebranding.
- `tenant.id` must equal the product Bot's id in `agents.yaml`; channel ids must not collide with
  rows from a previous package (boot fails "channel collides with a channel this package does not own"
  → wipe the DB).
- CopilotKit cross-sell (`MORE_FROM_COPILOTKIT` in `routes/_authed/onboarding.tsx`) and the
  "Powered by CopilotKit / Get a license" pill are still in place.

## Blockers
- Intelligence key `cpk-...` required (`INTELLIGENCE_API_KEY`); without it
  `/api/entitlements/runtime` is 401 and chat cannot run. `npx copilotkit@latest login` prints a
  dashboard URL with callback `127.0.0.1:<port>`; the user must paste the callback URL back.
- Model: Gemini keys only. `OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`,
  `BOT_MODEL=gemini-3.1-flash-lite`. Free tier = 20 req/day/model.
- Gemini 3.x requires echoing `extra_content.google.thought_signature` on assistant tool_calls;
  a plain OpenAI client gets 400 "Function call is missing a thought_signature" on turn 2 →
  needs a local shim that re-attaches signatures keyed by tool_call id.
- Single-user + public host triggers a no-sign-in warning (`OPENBOT_SINGLE_USER`); needs OAuth or
  a local proxy.

## Serving + model shim + computer (2026-12-24)
- Vite dev over the public proxy is unusable (1500+ module requests) and reads as a black page.
  Serve the build instead: `bun run build` in `openbot/app`, then `bun serve-yono.ts` (repo parent).
  It serves `app/dist`, proxies `/api` (+WS upgrades) to :12001, binds `::` (dual-stack), and injects
  a boot-diagnostics banner into index.html so a blank page explains itself.
  Any app edit now needs a rebuild — no HMR.
- `gemini-shim.ts` (session `shim`, 127.0.0.1:8899) fixes Gemini 3 `thought_signature`: stores each
  tool call's signature by id and re-attaches it on the way back in; parses SSE to catch streamed
  ones. `.env` `OPENAI_BASE_URL=http://127.0.0.1:8899/v1beta/openai`. Verified both streamed and
  non-streamed tool round trips (200).
- Computer: `docker compose up -d --build agent-computer` (Playwright Chromium, ~10 min build).
  `COMPUTER_TOKEN=openbot-dev-computer-token` must be set in `.env` — compose defaults to it but an
  empty value in `.env` wins and the server then sends no token. Checklist row goes `ready`.
  The egress filter refuses everything until a policy is pushed per Bot (`PUT /egress-policy`,
  `x-openbot-bot-id`); the server pushes `allow_all` by default, so a hand-driven bot id needs one.
  Verified: navigate to example.com returns title + text.
- Intelligence is not removable by a small patch: `CopilotRuntime` is built with
  `intelligence: intelligenceClient`; threads/messages/memory/learning all read through it, though
  `@copilotkit/runtime` also ships a non-Intelligence `CopilotSseRuntime` mode.
- **Full desktop on the computer** (2026-12-24): `agent-computer/desktop/desktop.sh` waits for the app's
  Xvfb socket, then runs icewm + xterm + pcmanfm + x11vnc(-localhost:5900) + websockify/noVNC(:6080).
  Dockerfile installs icewm/xterm/pcmanfm/x11vnc/novnc/websockify/xdotool/scrot/python3 and the CMD is
  `sh -c "sh desktop.sh & exec bun src/index.ts"` so bun stays PID 1. Compose publishes 6080 on loopback;
  `serve-yono.ts` proxies `/vnc/` (HTTP + WS) and `/vnc` redirects to the noVNC page with
  `path=vnc/websockify`. UI link added in `app/src/components/computer/computer-view.tsx`.
  `shell.ts` now passes DISPLAY/XAUTHORITY so Bot-run commands open windows on that desktop.
- apt inside the computer is unreliable through this sandbox's egress (mirror fetches take 6s+ and often
  time out) — not a config bug. Direct and proxied both flaky; `curl` retries succeed.
- The egress policy is per-Bot and lost when the container is recreated: re-push
  `PUT /egress-policy` for a hand-driven bot id after `docker compose up`.

## flag (2026-12-24, continued after the vision error)
- Product renamed Yono -> flag, on the user's mark: orange #FF5A1F, cream #F3EFE4,
  dark #0A0C0B. Assets in assets/brand (logo.svg, logo-mark.svg, banner.svg +
  rendered banner.png/logo.png/demo-app.png). Scratch banner.html/logo.html removed.
- Commits: 92f78e6 (rename + assets), d2d777a (favicon). .env already points
  TENANT_PACKAGE_DIR=../examples/flag.
- Running: `bun --env-file=openbot/.env src/index.ts` in openbot/server on 12001,
  `bun serve-flag.ts` at repo root on 12000. Build: `cd openbot/app && bun run build`
  (prebuild regenerates app/src/lib/generated/application-config.ts). Bun lives at
  ~/.bun/bin/bun. Public app: https://work-1-gmpvlgkycnlldjdk.prod-runtime.all-hands.dev/
- GitHub: the installation token has admin on yk445kauod-coder/wowdgits but cannot
  create repos (POST /user/repos and upstream fork both 403). Remote `fork` is set to
  https://github.com/yk445kauod-coder/flag.git; once the user creates the empty repo,
  `git push -u fork main` should work with the git credential helper (github-2).
- 2026-12-24: design system v1 (commit 35d60d9) — flag tokens + serif display, MicOrb is the mark,
  vendor upsell banner and products slide deleted, docs/design-system.md. Blanket sed of vendor
  names breaks `useCopilotKit` identifiers; rename prose only. Runtime still depends on
  INTELLIGENCE_API_URL (CopilotKit Intelligence) in 28 server files.
- 2026-12-24 later: `9946cf5` (first-day hero, empty state, vendor copy out) → `e6f6426` (palette
  darkened to a real 4.5:1 floor; theme-tokens regenerated; avatar tests look for the mark) →
  `c8cc006` (docs/running-for-free.md). App tests 2436/0; server 137 failures are pre-existing
  (need live providers). Dev script now serves app + API on 12000; DB `flag-pg`, model `flag-ollama`.
  **Chat answers** (2026-12-25): a live key replaced the expired one and the outage turned out to be
  Docker's MTU, not the key — compose now sets `NETWORK_MTU` (1400 here) on the bridge. The runtime
  stays (owner's decision); see docs/running-for-free.md.
- 2026-12-25 `040fb5a`: four boot bugs fixed (shim 0600, migrate 57P03, pgpassword outside $DATA,
  MTU), the stale `examples/openduet` duplicate deleted (it made every bundle bake OpenDuet), and
  the vendor-logo onboarding slide neutralised. Measured: image 4.07 GB, 7 s to healthy, local
  turn 2050-prompt @158 tok/s → 19.3 tok/s out. Deploy instructions + traps: deploy/README.md.
- 2026-12-24 `7800994`: guides render inside the app. `/docs/<path>` = app shell,
  `/docs/<path>?raw` = markdown; `app/src/components/docs/guide-body.tsx` draws it with
  Streamdown. Gotcha: Streamdown 2.6's rehype-harden shows "[blocked]" for any link it
  cannot resolve, so relative `foo.md` links must be rewritten to `/docs/...` first
  (`resolveGuideLinks`). Path traversal at `/docs/..%2f` is 404. Doc prose now says Flag,
  "Intelligence" is "Flag Cloud" everywhere user-facing.
- 2026-12-24 link to the live app: it binds `127.0.0.1:3001` (compose.tunnel.yaml) and
  `OPENBOT_SINGLE_USER=true`. Putting the work-host preview origin into `TRUSTED_ORIGINS`
  makes the server *refuse to boot* (config.ts `singleUserAllowed`): single-user may not be
  combined with a public name/IP, and it aborts the container. Only loopback or RFC1918
  passes. So the sandbox preview URL can show pages but every state-changing POST is
  refused; a genuinely public link needs OAuth (GOOGLE_/MICROSOFT_/OKTA_OAUTH_* +
  BETTER_AUTH_SECRET + BETTER_AUTH_URL) or the Oracle free VM. Reverse-proxying with a
  rewritten Origin would bypass the guard — don't without explicit consent.
- A tiny python TCP forwarder (`/tmp/fwd.py 12000 3001`) exposes the app on the work host;
  no socat in this image.
- 2026-12-24 background-work pause: one Settings switch (`background_work_pause`, migration 0069)
  holds check-ins, routines and the morning brief; read at each dispatch point, and a paused brief
  answers `paused: true` so Chat asks again after a resume (`aa483b0`, `9a012d8`). Live stack is
  `openbot/deploy/oracle/compose.yaml` (`flag:local`); rebuild with
  `docker compose up -d --build flag`. `typecheck:tests` has 5 errors that pre-date the gate; a full
  `server/tests` run trips Postgres max_connections (42 fails) — rerun flagged files alone.
- 2026-12-24 **Claude Duet is a real Anthropic product** (research preview 21 Oct 2026, GA 10 Dec
  2026; Pro/Max/Ultra/Team, not EEA/UK/CH; claude.ai/duet + iOS/Android/Mac). Full reference — UI,
  features, Flag's parity audit and the remaining gaps — in `claude-duet-reference.md`. Flag already
  matches it closely: Chat/Tasks/Make, channels, brief + Can wait, task groups, Allow once, computers
  with take-control, sessions, routines, model+effort, pause (built 2026-12-24). Real gaps: Talk in
  the composer, search past chats, turn-off/delete data, "Changed today".
- 2026-12-24 search across conversations (`7d1b326`): `/api/search?q=` reads mapped channels'
  transcripts through `copilotRuntime.history` as the actor, 4 at a time, ceilings 24 channels / 40
  matches, answers `{query,matches,read,truncated}`; screen is
  `app/src/components/shell/search-screen.tsx`, mounted in `createApp` behind `requireUser`.
  `createApp` has 38 positional params and `search` is last (index 37); the mount test pads the arg
  array to 37 so an inserted param turns its 200 into a 404. Run `bun test` from the repo root only —
  from `app/` the root bunfig preload is skipped and ~288 DOM tests fail on an empty `<div />`. Root
  baseline: 9957 pass / 21 fail (agent-mastra, web-bot-auth on bun 1.5, desktop, filter-proxy,
  network-guard, agent-bot timeout — all environmental); `bunx biome check .` has 279 pre-existing
  errors, so check touched files only.
- 2026-12-24 hosting a try-able install in this sandbox: postgres
  (`sudo -n docker run -d --name flag-test-db -p 5432:5432 -e POSTGRES_USER=openbot
  -e POSTGRES_PASSWORD=openbot pgvector/pgvector:pg17`), then
  `psql -c "create database openbot"`, `bun --env-file=../.env run db:migrate` in `openbot/server`,
  `bun run build` in `openbot/app` (tmux — the shell OOMs), server on 12001, `bun serve-flag.ts` on
  12000 (proxies `/api` + WS, binds `::`). Public URL is `work-1-<id>.prod-runtime.all-hands.dev`
  and changes per session. `serve-flag.ts` DIST was a dead `openduet` path; it now uses
  `import.meta.dir`. Complete onboarding with `POST /api/me/onboarding {"completed":true}`.
  Opening `/` auto-creates a "Flag" channel, so search reports `considered: 1`.
- **Without `INTELLIGENCE_API_KEY` there are no transcripts**: channel create and
  `history()` both fail with `PlatformRequestError` (`intelligence-memory-unavailable`), so search
  answers `considered: 1, read: 0` — the screen says "No conversation could be read just now",
  which is the honest state, not a bug. Real results need a Flag Cloud free-plan key.
