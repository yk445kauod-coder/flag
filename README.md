<p align="center">
  <img src="assets/brand/banner.png" alt="flag — a personal agent that works like an employee" width="100%">
</p>

<p align="center">
  <b>A personal agent that works like an employee.</b><br>
  Its own computer, browser, shell and desktop — doing the task while you watch, and asking for the
  wheel when the task needs your hands.
</p>

<p align="center">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-FF5A1F">
  <img alt="runtime" src="https://img.shields.io/badge/runtime-Bun%201.4-000">
  <img alt="model" src="https://img.shields.io/badge/model-any%20OpenAI--compatible-0A0C0B">
</p>

---

## What it is

flag is a chat you hand work to. Behind the chat is a machine that is actually its own: a Chromium it
drives, a shell it runs, files it keeps, a desktop you can open in a tab and take over. It is not a
browser extension and not a copilot bolted onto an editor — it is an employee with a computer.

| | |
| --- | --- |
| 🖥️ **A computer, not a browser** | Chromium, a root shell, a file manager and a window manager, all inside one container the agent owns. Watch it live, or take the mouse. |
| 👐 **Human in the loop** | The agent can stop and ask. You take the wheel, do the sensitive part (a password, a payment, a decision), and hand it back mid-task. |
| 🧠 **Threads and memory** | Conversations live in Postgres, so a restart does not lose the work. Intelligence keeps what it learned across them. |
| ⏰ **Async as well as sync** | Tasks run on a schedule and in the background; the morning brief is waiting whether or not you are. |
| 🔌 **Any model** | Anything speaking the OpenAI API: Gemini, Groq, OpenRouter, a local Ollama. |

## Demo

**The app** — the first-run checklist, where a missing model key or a missing database says so
instead of failing silently:

<p align="center"><img src="assets/brand/demo-app.png" alt="flag first run" width="90%"></p>

**Its computer** — the same machine, seen through noVNC: a window manager, a terminal, a file
manager and a browser the agent opens by itself:

<p align="center"><img src="assets/brand/demo-desktop.png" alt="The agent's desktop" width="90%"></p>

A real turn, over the API, with the model driving the computer:

```
you ›  Use your computer to run `ls -la /workspace`
tool   {"success":true,"delta":[{"op":"add","path":"/computer/commands/0",...}]}
flag   The workspace is empty.
```

## Quick start

```bash
git clone https://github.com/yk445kauod-coder/flag
cd flag/openbot
cp .env.example .env      # then set DATABASE_URL and a model key
docker compose up -d      # postgres, the server, and the agent's computer
```

The app is then on <http://localhost:12000>. `bun run start` runs the same stack without Docker.

## Publish it for free

flag is meant to run on a machine you own and reach the internet from there: no server bill, no
shipping a card, and the model keys never leave your disk.

- **Here, and on the internet** — `./flag-up.sh` starts the stack and prints the local address.
  `./flag-up.sh --public` starts it and opens a free Cloudflare quick tunnel, which prints a public
  `https://…trycloudflare.com` address. For an address that does not change, Tailscale Funnel gives
  the machine a stable `*.ts.net` name, also free.
- **A small server, always on** — Oracle Cloud's Always Free ARM VM (4 cores, 24 GB, no expiry).
  `sudo bash openbot/deploy/oracle/setup.sh` installs Docker, writes the secrets, and puts HTTPS in
  front on a free `sslip.io` hostname. A card proves you are a person; it is never charged.
- **No longer free** — a Hugging Face Docker Space needs a PRO subscription since December 2026.
  The image still builds, runs and migrates on Neon (`openbot/deploy/huggingface`), for whoever has
  a Space to put it in.

The front page is in [`site/`](site/index.html) and is published at
<https://yk445kauod-coder.github.io/flag/>.

## What was fixed to make it run

Three things stood between this code and a working agent on Gemini 3, and each is a small, local
change rather than a workaround:

1. **`thought_signature`** — Gemini signs every tool call and rejects the next turn without the exact
   value back. `openbot/docker/shim/gemini-shim.ts` records each signature and re-injects it, so a
   tool loop survives more than one step.
2. **Streamed tool calls** — the same API streams neither the `extra_content` key nor the `index` a
   strict OpenAI client requires. The shim rewrites both, keyed by call order.
3. **A stale `index.html`** — the static server cached the built index once, so after a rebuild the
   page asked for a bundle that no longer existed and died on a 404. It is now keyed by modification
   time.

## Layout

```
openbot/
├── app/             the SPA (React, Vite)
├── server/          the API: threads, tools, auth, the agent runtime
├── agent-computer/  the machine: Chromium, shell, files, desktop, egress policy
├── desktop/         the window manager + noVNC stack for that machine
├── docker/shim/     the Gemini signature shim
└── deploy/          Oracle, Hugging Face, and the notes that go with them
```

## Credit and licence

MIT, from [CopilotKit's OpenDuet](https://github.com/CopilotKit/OpenDuet). The desktop, the Gemini
shim, the static server and the deploy scripts are the work in this fork; everything underneath is
theirs. The licence and copyright notice travel with the code — see [LICENSE](LICENSE).
