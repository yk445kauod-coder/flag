---
title: Flag
emoji: 🖥️
colorFrom: indigo
colorTo: slate
sdk: docker
app_port: 7860
pinned: false
---

# Flag

A personal agent with its own computer: a browser, a shell, a desktop and a workspace, driven from a
chat. This Space runs the whole app in one container; the database lives at Neon because a Space's
disk is erased whenever it restarts.

## Deploy it

From a checkout of the repository:

```bash
export HF_TOKEN=hf_...        # https://huggingface.co/settings/tokens — "write" scope
bash openbot/deploy/huggingface/publish.sh <your-user>/<space-name>
```

The script copies `openbot/` into a scratch repository, drops this README at its root so Hugging Face
knows the SDK and the port, and force-pushes it to the Space. The Space then builds the repository's
own `Dockerfile`.

## Variables the Space needs

Settings → Variables and secrets. `DATABASE_URL`, `OPENAI_API_KEY` and `INTELLIGENCE_API_KEY` belong in **Secrets**.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | `postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/flag?sslmode=require` |
| `OPENBOT_PUBLIC_URL` | `https://<user>-<space>.hf.space` |
| `OPENBOT_APP_URL` | same as above |
| `OPENBOT_SINGLE_USER` | `true` — until you configure a sign-in provider |
| `INTELLIGENCE_API_URL` | `https://api.intelligence.copilotkit.ai` |
| `INTELLIGENCE_GATEWAY_WS_URL` | `wss://realtime.intelligence.copilotkit.ai` |
| `INTELLIGENCE_API_KEY` | your `cpk-…` key from CopilotKit Intelligence — a secret; the server exits without it |
| `COMPUTER_TOKEN` | any long random string |
| `KEY_ENCRYPTION_KEY` | 32 random bytes, base64: `head -c 32 /dev/urandom \| base64` |
| `OPENAI_API_KEY` | your key (a free Google AI Studio / Groq / OpenRouter key is enough) |
| `OPENAI_BASE_URL` | Gemini: `http://127.0.0.1:8899/v1beta/openai` · Groq: `https://api.groq.com/openai/v1` · OpenRouter: `https://openrouter.ai/api/v1` |
| `OPENAI_MODEL` | e.g. `gemini-3.1-flash-lite`, `llama-3.3-70b-versatile`, `deepseek/deepseek-chat-v3-0324:free` |

Bun's Postgres client speaks no SNI, so a Neon host needs its endpoint named as well:
`...?sslmode=require&options=endpoint%3D<endpoint-id>`, where the id is the first label of the
host (`ep-xxx` in `ep-xxx.c-10.eu-central-1.aws.neon.tech`). Without it the server exits with
`Endpoint ID is not specified`.

The image starts a small shim on `127.0.0.1:8899` that carries Gemini 3's `thought_signature` across
tool calls; pointing `OPENAI_BASE_URL` at it makes Gemini work without any other change. With Groq or
OpenRouter, point straight at them — the shim is inert.

## What a free Space costs you

- It sleeps after 48 hours with no traffic and wakes in about a minute on the next visit.
- Its disk is wiped on restart: the workspace and browser profiles reset, the database does not.
- 2 vCPU and 16 GB is enough for one Bot browsing at a time, not for a crowd.

`.github/workflows/keep-awake.yml` in the source repository pings this URL every 20 minutes so the
48-hour timer never runs out — free on public repositories, and the closest thing to always-on
without a card.
