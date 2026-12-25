# Running flag for nothing

What it actually costs to run this install, layer by layer, what can be made free without touching
the product, and what cannot be made free until one dependency is replaced. Written after testing
each claim on this machine (December 2026); the numbers are what was measured, not what a pricing
page promised.

## The four layers

| Layer | What it does | Cost today | Can it be free? |
| --- | --- | --- | --- |
| Postgres | Bots, settings, tasks, files, users | Docker image, local disk | **Yes, already is** |
| The model | Writes the replies | Provider API key | **Yes, already is** — Ollama |
| The agent runtime | Durable threads, memory, runs the turn | Hosted service, licensed | **No, not yet** — see below |
| The web app | The interface | Static files | **Yes, already is** |

The first, second and fourth layers run for $0 on this machine right now: `flag-pg`
(pgvector/pg16) and `flag-ollama` with `qwen3:0.6b`, 523 MB on disk, answering at
`http://127.0.0.1:11434/v1` in the OpenAI chat-completions shape the server already speaks.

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

## The three ways out, priced

### A. Replace the runtime with one in this repo (recommended)

Keep the product, remove the dependency. The seam is small and already isolated: one file
constructs the client, and one interface (`CopilotKitIntelligence`) is what the rest of the server
holds. What replaces it:

| Piece | Where it lands | Effort |
| --- | --- | --- |
| Threads and messages in Postgres | new `threads`, `thread_messages` tables, a store beside `server/src/memory/` | 1 day |
| The turn: prompt assembly, streaming, persistence | a `LocalAgent` beside `server/src/copilot.ts`, calling any OpenAI-compatible endpoint | 1–2 days |
| AG-UI over SSE (`RUN_STARTED`, `TEXT_MESSAGE_*`, `RUN_FINISHED`) so the existing React client is unchanged | the route `/api/copilotkit` already mounted in `server/src/app.ts` | 1 day |
| The boot check, the setup rows, the first-day greeting, the morning brief | swap `intelligenceClient.*` for the store; the copy already says "agent runtime" | ½ day |
| Memory (what a Bot remembers between threads) | a `memories` table plus a retrieval step in prompt assembly | 1–2 days |
| Tools, approvals, check-ins | already server-side; they need the local turn to call back into them | 2–3 days |

Roughly **one focused week** for conversations that stream, persist and answer with a local model,
and a second week for memory and tools at the quality the rest of the app assumes. Nothing in it
costs money: Postgres and Ollama are already here, and the model can be swapped for anything
OpenAI-compatible (`OPENAI_BASE_URL`), including a llama.cpp or LM Studio server on the same box.

The risk is honest and bounded: the first week produces a chat that answers, the second makes it as
capable as the hosted one, and until then a deployment can keep using the hosted service.

### B. A free hosted tier

Several providers give a small free quota (Groq, Cerebras, Google AI Studio, Mistral, OpenRouter's
`:free` models). They are genuinely free for the *model* layer and drop straight in through
`OPENAI_BASE_URL` + `OPENAI_API_KEY`. They do not help with the runtime: it is the same licensed
service either way, so this only lowers the cost of layer two, which Ollama already makes $0.

### C. Keep the hosted runtime and pay

The service is licensed per project. Nothing here can change that, and an expired key is the
symptom. This is the only path that keeps today's feature set without code.

## What "free" means for the person using it

- **Data**: everything except threads lives in this install's Postgres. With option A, threads do
  too, and the install becomes self-contained — which is also what makes the onboarding line "your
  Bots and settings stay in this install's database" true for conversations as well.
- **Telemetry**: the runtime sends usage events unless `DO_NOT_TRACK=1` or
  `COPILOTKIT_TELEMETRY_DISABLED=true`. With option A there is nothing to send.
- **Hardware**: `qwen3:0.6b` runs in 1 GB of RAM. A 7–8B model at Q4 needs ~6 GB and reads well
  enough for chat; that is the practical floor for a laptop that feels responsive.

## What was done in this pass

- Ollama and Postgres run locally; the model is pulled and answering.
- `OPENAI_BASE_URL` points at Ollama, so the model layer is free today.
- The setup checklist, the config error and the onboarding copy call the runtime the **agent
  runtime**, not the vendor's product name, so the screen a person is asked to complete names only
  flag.
- This file records why the remaining layer is not free yet, and what removing it costs.

## The next commit, in order

1. `threads` + `thread_messages` tables and a store, with the existing `/api/channels/*` routes
   reading history from it when `LOCAL_AGENT=1`.
2. A local turn that streams into the AG-UI events the app already renders.
3. Point the first-day greeting, the morning brief and the setup row's "ready" test at the local
   runtime.
4. Only then delete the hosted client, so no commit leaves the app with no runtime at all.
