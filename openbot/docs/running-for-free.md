# Running flag for nothing

What it actually costs to run this install, layer by layer, which layers are free and which one is
licensed, and why the licensed one stays. Written after testing each claim on this machine
(December 2026); the numbers are what was measured, not what a pricing page promised.

## The four layers

| Layer | What it does | Cost today | Can it be free? |
| --- | --- | --- | --- |
| Postgres | Bots, settings, tasks, files, users | Docker image, local disk | **Yes, already is** |
| The model | Writes the replies | Provider API key | **Yes, already is** — Ollama |
| The agent runtime | Durable threads, memory, runs the turn | Hosted service, licensed | **No** — kept by decision, see below |
| The web app | The interface | Static files | **Yes, already is** |

The first, second and fourth layers run for $0 on this machine right now: `flag-pg`
(pgvector/pg17) and `flag-ollama` with `qwen3:0.6b`, 522 MB on disk, answering at
`http://127.0.0.1:11434/v1` in the OpenAI chat-completions shape the server already speaks.

Measured here, on 15 GB of RAM with no GPU: a one-sentence answer in 0.4 s with thinking off and
2.9 s with it on; the router's shape (`response_format: json_object`, no `max_tokens`) answers in
2.2 s, inside the router's 10 s timeout.

One trap worth knowing. `qwen3:0.6b` is a reasoning model, and its hidden thinking is billed
against `max_tokens`. A request that allows 60 tokens came back with `content: ""` — 60 tokens of
thinking and nothing said. Either leave `max_tokens` at a few hundred or send
`"reasoning_effort": "none"`, which Ollama honours on this endpoint; the native `think: false` is
not read by the OpenAI shim.

## Why the runtime is the one that cannot be free

`server/src/copilot.ts` builds one object at startup:

```ts
const intelligenceClient: CopilotKitIntelligence = … // @copilotkit/runtime
```

Everything conversational goes through it: `getThreadMessages` for history, the gateway websocket
(`ɵgetRunnerWsUrl`, `ɵgetRunnerAuthToken`) for live runs, and the licence check at boot. It is a
client for a hosted, licensed service, not an open protocol. Two consequences:

1. **A key is required to start.** `INTELLIGENCE_API_URL`, `INTELLIGENCE_GATEWAY_WS_URL` and
   `INTELLIGENCE_API_KEY` are mandatory (`docs/configuration.md`), and a partial set refuses boot.
2. **The key that ships with an evaluation install expires.** Probed here:
   `401 CLERK_TOKEN_INVALID`. When that happens every conversation opens empty and every turn
   fails — the app looks broken because the half of it that answers is unreachable.

Pointing `INTELLIGENCE_API_URL` at a local port does not help on its own: the port would have to
speak the vendor's private protocol, including its websocket runner. That is not a stub, it is a
reimplementation of a closed service, and it is not something this repository should ship.

## The decision: the runtime stays

The owner's call is to keep the CopilotKit runtime rather than replace it, so this document records
that decision and what follows from it instead of a migration plan. Three things follow.

**1. The install is free in three layers and licensed in one.** Clone, Postgres, Ollama and the web
app cost nothing and work offline; conversations run through the hosted runtime, which is licensed
per project. That is the honest shape of "free": 3 of 4 layers forever, and one layer that needs a
key.

**2. The key is the install's one required purchase — or its one free grant.** A project key is
minted by the vendor's CLI and copied into `.env`:

```sh
npx --yes copilotkit@latest project select   # writes CPK_INTELLIGENCE_API_KEY
bun openbot/scripts/setup-learning.ts        # copies it in as INTELLIGENCE_API_KEY
```

`INTELLIGENCE_API_URL`, `INTELLIGENCE_GATEWAY_WS_URL` and `INTELLIGENCE_API_KEY` must all be set;
a partial set refuses boot on purpose, so a half-configured install says so rather than answering
nothing. An evaluation key expires — when it does the server logs
`intelligence-entitlement-unreadable` and conversations open empty, which is the app's loudest
honest failure: it names the runtime, not the vendor.

**3. Everything around the runtime is still made cheap**, because cost is not only licences:

- The model is `OPENAI_BASE_URL` + `OPENAI_API_KEY`, so it can be Ollama on this machine, a
  free-quota hosted model (Groq, Cerebras, Google AI Studio, Mistral, OpenRouter `:free`), or a paid
  one, without touching code.
- Data stays local: Postgres and the volumes hold Bots, settings, tasks, files, users, approvals,
  and the audit trail. Conversations and memory are the runtime's.
- `DO_NOT_TRACK=1` or `COPILOTKIT_TELEMETRY_DISABLED=true` stops usage events reaching the vendor.

### What was considered and rejected

Replacing the runtime with one in this repo — threads in Postgres, a local turn streaming AG-UI over
the route `/api/copilotkit` already mounts — is technically possible and priced at roughly a week for
conversations plus a second week for memory and tools at the quality the rest of the app assumes.
It was rejected: it would rebuild a working, licensed service, and the product would carry that
maintenance for as long as it lives. The seam stays where it is (`server/src/copilot.ts`,
`CopilotKitIntelligence`), so the decision can be revisited in a branch without the app noticing.

## What "free" means for the person using it

- **Data**: everything except threads and memory lives in this install's Postgres and volumes.
- **Telemetry**: the runtime sends usage events unless `DO_NOT_TRACK=1` or
  `COPILOTKIT_TELEMETRY_DISABLED=true`.
- **Hardware**: `qwen3:0.6b` runs in 1 GB of RAM. A 7–8B model at Q4 needs ~6 GB and reads well
  enough for chat; that is the practical floor for a laptop that feels responsive.
- **Account**: one runtime project. No per-seat licence, no per-message billing in this repo.

## What was done in this pass

- Ollama and Postgres run locally; the model is pulled and answering.
- `OPENAI_BASE_URL` points at Ollama, so the model layer is free today.
- The setup checklist, the config error and the onboarding copy call the runtime the **agent
  runtime**, not the vendor's product name, so the screen a person is asked to complete names only
  flag.
- This file records what is free, what is licensed, and why the licensed part stays.

## What the free runtime plan grants, read from the key

Asking the runtime's own SDK (`getRuntimeEntitlements()`) with this install's project key, rather
than reading a pricing page:

```json
{"status":"ready","entitlement":{"active":true,"source":"managedOrgSubscription",
 "features":{"memory":false,"learning":false,"self_learning":true,"managed_channels":true,
             "managed_channels.slack":true,"managed_channels.teams":true,"analytics":true},
 "limits":{"threads.max_count":200,"threads.retention_hours":72,
           "interactions.max_monthly":1000,"multimodal_storage_gb":1,
           "managed_channels.max_channels":0,"managed_channels.max_lifetime_turns":500},
 "planCode":"free"}}
```

Three things follow, and the first one matters more than the rest:

- **Memory is off on the free plan.** `features.memory: false` is the licensed feature the runtime
  gates, and it is what makes a Bot remember what it learned last week. Conversations still run;
  recall is empty. A Bot that resets every thread is a demo, not a coworker — so if the product is
  going to feel like the one in the design, memory is the line item to buy, not the model.
- **The ceiling is a thousand turns a month**, two hundred threads, seventy-two hours of retention.
  For one person trying it, generous. For a team, the first week.
- **`self_learning` is on while `learning` is off**, and `managed_channels: true` beside
  `managed_channels.max_channels: 0`. The two pairs contradict each other; treat the numeric limit
  as the truth and the booleans as marketing, and check by connecting a channel before promising it.

## Verified in the image, on four cores (25 December 2026)

The numbers above were measured against Ollama on a host. The same stack was then built as the
container image `Dockerfile` produces and run end to end from `deploy/oracle/compose.yaml` with
`--profile local-model` — Ollama and `qwen3:0.6b` in a second container — and a live runtime key:

| What | Result |
| --- | --- |
| Image | 4.07 GB: server, SPA, Chromium, s6, Bun, the shim |
| `docker compose up -d` → `/health` 200, fresh volumes, migrations run | **7 s** |
| `/api/capabilities` | `mode: intelligence` |
| Runtime entitlement, with the key | readable; `api.intelligence.copilotkit.ai` answers `200` |
| A real turn, runtime → local model | 2050-token prompt at **158 tok/s**, 247 tokens out at **19.3 tok/s** |

That last row is the honest shape of a local model here: it works, and a turn carrying the system
prompt, the tool list and the history takes about thirteen seconds on four cores before it says
anything. A free hosted key answers the same turn in two. Both cost nothing; only one feels like a
coworker. `qwen3:0.6b` also writes its plan into the chat — one turn opened with "Tell them I can
help with tasks, and explain my capabilities" — which is what 0.6B of parameters does. Treat it as
the proof the pipe is connected, not as the model to ship; a 7–8B Q4 at ~6 GB, or a free key, is the
floor for something a person would keep open.

## The next steps, in order

1. Refresh the runtime key with `scripts/setup-learning.ts` when the current one expires, and check
   `INTELLIGENCE_*` names the live project rather than a stub port.
2. Keep `DO_NOT_TRACK=1` in this install's `.env` so usage events stay on the machine.
3. When a newer model is worth it, change `model.yaml` and the Ollama tag, nothing else.
