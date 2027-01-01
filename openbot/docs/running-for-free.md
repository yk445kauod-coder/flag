# Running Flag for nothing

What it actually costs to run this install, layer by layer, which layers are free and which one is
licensed, and why the licensed one stays. Flag is by Egytronic, and everything below keeps Flag —
and only Flag — on screen: the one hosted service a deployment talks to is called the **agent
runtime** in the product, and **Flag Cloud** where a sentence needs a name for it.

Written after testing each claim on a real machine (December 2026); the numbers are what was
measured, not what a pricing page promised.

## The free, permanent home, start to finish

This is the answer in one place; the rest of this file is the evidence behind each line. Every step
below costs nothing and keeps running after the machine that built it is gone.

1. **A server for nothing.** Oracle Cloud **Always Free**: one Ampere A1 instance, 4 cores and
   24 GB, always on, no expiry. A card is needed for identity check only. `deploy/oracle/setup.sh`
   installs Docker, builds the image and starts it with a certificate. No card? A Hugging Face
   Space plus a Neon database is the second always-free path, in `deploy/README.md`.
2. **A database for nothing.** The image carries Postgres itself (`EMBEDDED_POSTGRES=on`), so the
   VM's own disk is the database. Nothing to rent, and `deploy/oracle/backup.sh` dumps it.
3. **A model for nothing.** Two choices, both $0: `ollama` in the same compose stack behind the
   `local-model` profile, or a free-tier key (Google AI Studio, Groq, Cerebras, OpenRouter `:free`)
   set as `OPENAI_BASE_URL` + `OPENAI_API_KEY`. Both were measured here; see the table lower down.
4. **The runtime key for nothing.** A project on Flag Cloud's free plan is $0 and is what this
   install was measured with (`planCode: "free"`). Its ceiling is a thousand turns a month — see
   "What the free runtime plan grants" — and the key is refreshed with
   `scripts/setup-learning.ts` when it expires. That refresh is the only recurring chore.
5. **Nothing that bills by surprise.** No telemetry leaves the machine (`server/src/telemetry.ts`),
   no per-seat fee, no managed-channel subscription.

That stack is $0 recurring, permanently, with one soft ceiling: a thousand turns a month. Past it,
either Flag Cloud's paid plan or the local-runtime branch described at the end is the answer.
The one licensed part is the hosted conversation service, and the app names it as the agent runtime
wherever it has to.

## The four layers

| Layer | What it does | Cost today | Can it be free? |
| --- | --- | --- | --- |
| Postgres | Bots, settings, tasks, files, users | In the image, on local disk | **Yes, already is** |
| The model | Writes the replies | Provider API key | **Yes, already is** — Ollama |
| The agent runtime | Durable threads, memory, runs the turn | Flag Cloud, licensed | **No** — kept by decision, see below |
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
client for a hosted, licensed service, not an open protocol; those identifiers are the client
library's and stay as they are in code. Two consequences:

1. **A key is required to start.** `INTELLIGENCE_API_URL`, `INTELLIGENCE_GATEWAY_WS_URL` and
   `INTELLIGENCE_API_KEY` are mandatory (`docs/configuration.md`), and a partial set refuses boot.
   The `INTELLIGENCE_` prefix is the historical name of that configuration block; the product calls
   the service the agent runtime.
2. **The key that ships with an evaluation install expires.** Probed here:
   `401 CLERK_TOKEN_INVALID`. When that happens every conversation opens empty and every turn
   fails — the app looks broken because the half of it that answers is unreachable.

Pointing `INTELLIGENCE_API_URL` at a local port does not help on its own: the port would have to
speak the runtime's private protocol, including its websocket runner. That is not a stub, it is a
reimplementation of a closed service, and it is not something this repository should ship.

## The decision: the runtime stays

The owner's call is to keep the AG-UI runtime rather than replace it, so this document records
that decision and what follows from it instead of a migration plan. Three things follow.

**1. The install is free in three layers and licensed in one.** Clone, Postgres, Ollama and the web
app cost nothing and work offline; conversations run through Flag Cloud, which is licensed
per project. That is the honest shape of "free": 3 of 4 layers forever, and one layer that needs a
key.

**2. The key is the install's one required purchase — or its one free grant.** A project key is
minted in the console of the Flag Cloud organisation that owns this deployment, and copied into
`.env`:

```sh
bun openbot/scripts/setup-learning.ts        # copies the project key in as INTELLIGENCE_API_KEY
```

`INTELLIGENCE_API_URL`, `INTELLIGENCE_GATEWAY_WS_URL` and `INTELLIGENCE_API_KEY` must all be set;
a partial set refuses boot on purpose, so a half-configured install says so rather than answering
nothing. An evaluation key expires — when it does the server logs
`intelligence-entitlement-unreadable` and conversations open empty, which is the app's loudest
honest failure: it names the runtime, not its operator.

**3. Everything around the runtime is still made cheap**, because cost is not only licences:

- The model is `OPENAI_BASE_URL` + `OPENAI_API_KEY`, so it can be Ollama on this machine, a
  free-quota hosted model (Groq, Cerebras, Google AI Studio, Mistral, OpenRouter `:free`), or a paid
  one, without touching code.
- Data stays local: Postgres and the volumes hold Bots, settings, tasks, files, users, approvals,
  and the audit trail. Conversations and memory are the runtime's.
- Usage events are off: `server/src/telemetry.ts` opts the runtime out before it starts, so nothing
  reaches the runtime operator and nothing on an event names the product. An operator who wants the runtime's
  own events back sets `COPILOTKIT_TELEMETRY_DISABLED=false`.

### What was considered and rejected

Replacing the runtime with one in this repo — threads in Postgres, a local turn streaming AG-UI over
the route `/api/copilotkit` already mounts — is technically possible and priced at roughly a week for
conversations plus a second week for memory and tools at the quality the rest of the app assumes.
It was rejected: it would rebuild a working, licensed service, and the product would carry that
maintenance for as long as it lives. The seam stays where it is (`server/src/copilot.ts`,
`CopilotKitIntelligence`), so the decision can be revisited in a branch without the app noticing.

## What "free" means for the person using it

- **Data**: everything except threads and memory lives in this install's Postgres and volumes.
- **Telemetry**: none. The runtime's own usage events are opted out of at startup; setting
  `COPILOTKIT_TELEMETRY_DISABLED=false` is the only way to have them.
- **Hardware**: `qwen3:0.6b` runs in 1 GB of RAM. A 7–8B model at Q4 needs ~6 GB and reads well
  enough for chat; that is the practical floor for a laptop that feels responsive.
- **Account**: one Flag Cloud project. No per-seat licence, no per-message billing in this repo.

## What was done in this pass

- Ollama and Postgres run locally; the model is pulled and answering.
- `OPENAI_BASE_URL` points at Ollama, so the model layer is free today.
- The setup checklist, the config error and the onboarding copy call the runtime the **agent
  runtime**, not the vendor's product name, so the screen a person is asked to complete names only
  Flag. The two places that had to name the hosted project call it **Flag Cloud**.
- The guides the checklist links to are served by this install at `/docs/...`: they are copied into
  the image (`COPY docs app/dist/docs`), answered by the same `serveStatic` as the app, and reachable
  on a machine with no internet. Nothing sends a reader to somebody else's address.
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
  gates. Flag does not rent memory from the runtime: recall is this deployment's own pgvector
  table (see below), so a Bot still remembers what it learned last week on the free plan. What the
  plan withholds is the runtime's own copy of it, not the product's.
- **The ceiling is a thousand turns a month**, two hundred threads, seventy-two hours of retention.
  For one person trying it, generous. For a team, the first week.
- **`self_learning` is on while `learning` is off**, and `managed_channels: true` beside
  `managed_channels.max_channels: 0`. The two pairs contradict each other; treat the numeric limit
  as the truth and the booleans as marketing, and check by connecting a channel before promising it.

## Memory without the licence: vectors in Postgres

`features.memory: false` is the free plan's one real limit, so memory is not rented from the runtime
here. It is this deployment's own table, and recall ranks by meaning:

- `personal_memories.embedding` is a `pgvector` column, written whenever a memory is created, formed
  by a Bot, edited, or imported. `personal_memories.embedding_model` records which model made the
  vector, because two models' vectors are not comparable — a query filters on it rather than trusting
  the order to sort it out.
- Recall embeds the turn's own question (the middleware reads the last person message before the run)
  and orders by cosine distance inside the same permission filter recall always applied: the owner,
  the Bot that formed a memory, the sources it is allowed to read. The vector is a ranking, never an
  access path.
- `remember_personal_fact`, `save_observed_memory`, `recall_personal_memory` and
  `forget_personal_memory` are unchanged from the user's side. What changed is that recall answers
  "what do you know about my marathon" with the marathon memory rather than the newest three.

Turn it on by naming a model; leave it unset and nothing happens:

```sh
OPENBOT_EMBEDDING_MODEL=nomic-embed-text          # or text-embedding-3-small, mxbai-embed-large…
OPENBOT_EMBEDDING_BASE_URL=http://ollama:11434/v1 # optional: embed locally, chat elsewhere
```

Three honest caveats:

- **The column has no declared width.** Drizzle's `vector({dimensions})` would bind the table to one
  model for the life of the database; this column accepts any model's output instead. The price is
  that pgvector cannot build an index on it, so recall scans the person's rows. For thousands of
  memories that is microseconds; for millions it would be the wrong shape, and the fix would be a
  migration to a fixed width.
- **Embedding is best effort.** A memory is stored even when the provider is down; the sixty-second
  sweep (`embedPending`) gives it a vector later. The worst case is a memory recalled by recency
  until then, never a memory that was lost.
- **Two models in one table is fine, mixed in one query is not.** Rows embedded by a model that is no
  longer configured simply drop out of the semantic ordering and come back through the substring and
  recency paths. Re-embedding them is a one-line `UPDATE … SET embedding = NULL` and a sweep.

## Verified in the image, on four cores (25 December 2026)

The numbers above were measured against Ollama on a host. The same stack was then built as the
container image `Dockerfile` produces and run end to end from `deploy/oracle/compose.yaml` with
`--profile local-model` — Ollama and `qwen3:0.6b` in a second container — and a live runtime key:

| What | Result |
| --- | --- |
| Image | 4.07 GB: server, SPA, Chromium, s6, Bun, the shim |
| `docker compose up -d` → `/health` 200, fresh volumes, migrations run | **7 s** |
| `/api/capabilities` | `mode: intelligence` |
| Runtime entitlement, with the key | readable; the project's API host answers `200` |
| A real turn, runtime → local model | 2050-token prompt at **158 tok/s**, 247 tokens out at **19.3 tok/s** |
| `/docs/README.md` on the same origin | **200**, `text/markdown` |

That last row is the honest shape of a local model here: it works, and a turn carrying the system
prompt, the tool list and the history takes about thirteen seconds on four cores before it says
anything. A free hosted key answers the same turn in two. Both cost nothing; only one feels like a
coworker. `qwen3:0.6b` also writes its plan into the chat — one turn opened with "Tell them I can
help with tasks, and explain my capabilities" — which is what 0.6B of parameters does. Treat it as
the proof the pipe is connected, not as the model to ship; a 7–8B Q4 at ~6 GB, or a free key, is the
floor for something a person would keep open.

## Running it on a machine with no Docker

`flag-up.sh` and `openbot/scripts/start.sh` both hand Postgres, the computer and the Bot containers
to a Docker daemon. A CI runner, a sandbox or a spare box without one can still run Flag, because
all four parts install as ordinary processes. `scripts/stack.sh` is that path:

```sh
./scripts/stack.sh up       # postgres, migrate, ollama, computer, server, app
./scripts/stack.sh status
./scripts/stack.sh down
```

It reads the same `openbot/.env`, starts only what is not already answering, and stops only the
processes whose pids it wrote to `flag/runtime/pid/` — never a port holder it did not launch. The
app is served from `openbot/app/dist` on 12000 and 12001, the API on 12002, the computer on 4100,
and Ollama on 11434, which is the address `OPENAI_BASE_URL` already names.

Two things bite a first run on a bare Debian box:

- **Debian ships no `pgvector` package** (neither `postgresql-16-pgvector` nor 15 exists in bookworm
  or trixie), so `CREATE EXTENSION vector` fails, `personal_memories` does not migrate, and the
  failure surfaces as "the vector column does not exist" rather than as a missing extension. Build it
  from source: `apt install postgresql-server-dev-<N> build-essential`, then
  `git clone https://github.com/pgvector/pgvector && make && make install`. If the build stops with
  `clang: /tmp/_MEI…/libstdc++.so.6: version GLIBCXX_3.4.32 not found`, a PyInstaller bundle has
  leaked its own `LD_LIBRARY_PATH` into the shell: `env -u LD_LIBRARY_PATH make with_llvm=no install`
  skips the LLVM bitcode step that needs that clang entirely.
- **The computer needs a display and a token.** `COMPUTER_TOKEN` cannot be empty — the process drives
  a browser holding real logins and refuses to start without the secret its caller must present — and
  headed Chromium needs `Xvfb` plus a writable `PROFILES_DIR`. The script supplies both.

Everything above is free forever, and none of it needs a key. What still does is the agent runtime:
conversations go through it, so an install with a stub `INTELLIGENCE_API_URL` comes up green, marks
the Bot computer ready, and cannot answer a message. That is the one layer of four to buy.

## The next steps, in order

1. Refresh the runtime key with `scripts/setup-learning.ts` when the current one expires, and check
   `INTELLIGENCE_*` names the live project rather than a stub port.
2. Leave `COPILOTKIT_TELEMETRY_DISABLED` alone. It defaults to `true` (`server/src/telemetry.ts`),
   so usage events stay on the machine unless an operator turns them on.
3. When a newer model is worth it, change `model.yaml` and the Ollama tag, nothing else.
