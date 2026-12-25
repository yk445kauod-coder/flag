# Research: what makes flag cheap, and what makes it look like flag

Two questions were asked of this codebase: can the whole thing — product and agent — be run for
nothing, and can it be redesigned so every surface is flag's own, with the supplied mark, a
Claude-like calm, and no other company's name on it. This file is the research behind both, with the
numbers measured on the development machine (December 2026) rather than copied from a pricing page.

The owner then made two decisions that bound the answers:

1. **The runtime stays.** CopilotKit is not replaced. `copilotkit.runAgent`, the provider, the
   renderers and `server/src/copilot.ts` keep working as they are.
2. **Egytronic must appear.** It is the maker, and a product that hides its maker reads as nobody's.

## 1. The stack, layer by layer, measured

| Layer | Runs as | Measured cost | Free? |
| --- | --- | --- | --- |
| Database | `pgvector/pgvector:pg17`, 687 MB image | local disk, ~30 MB per install | yes |
| Model server | `ollama/ollama`, `qwen3:0.6b` at 522 MB | ~1 GB RSS while answering | yes |
| API server | `bun` on 12001 | one process, ~200 MB | yes |
| Web app | Vite dev, or static `dist/` behind any static host | nothing | yes |
| Agent runtime | hosted, keyed by `INTELLIGENCE_API_KEY` | a project key | no — licensed |

Two ways to run it, both in this repo:

**All-in-one, one command.** `scripts/start.sh` brings up `docker-compose.yml` and then verifies
each service answers as us: Postgres, a one-shot migrator, the server, the agent's computer
(`agent-computer/`), the supervisor, and the optional SPIRE pair for workload identity. Every image
but the optional SPIRE pair is built from this repository, and none of it is metered.

**Light, on a laptop.** What was actually run here, and the cheapest path that still exercises the
real product:

```sh
docker run -d --name flag-pg -p 127.0.0.1:5432:5432 \
  -e POSTGRES_DB=openbot -e POSTGRES_USER=openbot -e POSTGRES_PASSWORD=openbot \
  pgvector/pgvector:pg17
docker run -d --name flag-ollama -p 127.0.0.1:11434:11434 \
  -v flag-ollama-data:/root/.ollama ollama/ollama
docker exec flag-ollama ollama pull qwen3:0.6b
(cd server && bun --env-file=../.env scripts/migrate.ts)
bun run --filter server dev          # 12001
APP_PORT=12000 bun run --filter app dev   # 12000
```

`OPENAI_BASE_URL=http://127.0.0.1:11434/v1` is all the model layer needs, because the server speaks
the OpenAI chat-completions shape and Ollama answers it.

## 2. The one layer that is licensed, and what it costs to keep

`server/src/copilot.ts` builds a single `CopilotKitIntelligence` client. All conversation goes
through it: thread history, the gateway websocket that runs a turn, and the licence check at boot.
It is a client for a hosted service, not an open protocol, so "free" ends at that boundary.

What that means in practice, verified here:

- A partial `INTELLIGENCE_*` set refuses boot, on purpose, rather than booting into a product that
  cannot answer.
- An expired key logs `intelligence-entitlement-unreadable`, and every conversation opens empty.
  The screens say *agent runtime*, never the vendor, so the failure names the layer honestly.
- A fresh key is minted by the vendor's own CLI and copied in by `scripts/setup-learning.ts`.

**The alternative was priced and rejected.** The seam is small — one file, one interface — so a
local runtime (threads in Postgres, a turn streaming AG-UI over the `/api/copilotkit` route already
mounted, memory in a table, tools calling back into server-side approvals) was scoped at roughly a
week for conversations and a second week before memory and tools reach parity. It would make the
install self-contained and telemetry-free, and it would replace a working service the owner has
chosen to keep. The decision stands in `docs/running-for-free.md`; the seam stays where it is so it
can be revisited in a branch.

**What is still made free around it**

| Lever | Setting | Effect |
| --- | --- | --- |
| Local model | `OPENAI_BASE_URL=http://127.0.0.1:11434/v1` | replies cost nothing |
| Free-quota hosted model | same two variables pointing at Groq, Cerebras, Google AI Studio, Mistral, or an OpenRouter `:free` slug | a small free allowance per day; limits change, so check the provider's page before relying on one |
| No telemetry | `DO_NOT_TRACK=1` or `COPILOTKIT_TELEMETRY_DISABLED=true` | usage events stay on the machine |
| Data locality | Postgres + volumes | Bots, settings, tasks, files, users, approvals, audit trail |

## 3. Design research: the Anthropic language, in principles

The brief was the Flag mark and the Claude interface's temperament. The temperament is not a
palette you copy; it decomposes into rules, and the rules are what this design system encodes.

| Principle | What it means on screen | Where it lives here |
| --- | --- | --- |
| Warm paper, not white | grounds are cream and bone; pure white is never a surface | `--flag-paper #f4f0e7`, `--flag-paper-2 #efe9dd`, `--flag-card #fcfaf5` |
| Ink, not black | text is a warm near-black with two quieter greys, all measured for contrast | `--flag-ink #14110e`, `--flag-ink-2 #57514a`, `--flag-ink-3 #655d54` |
| Two voices | a serif for display and a neutral sans for everything the person acts on | `--font-display` Instrument Serif, `--font-sans` Inter |
| One accent, warm | the brand colour appears where a hand would point, nowhere else | `--flag-orange #ff5a1f` (mark), `--flag-ember #ab380a` (text-safe accent) |
| Quiet chrome | hairlines instead of boxes, no drop shadows stacking, no gradients on content | `--duet-hair 11%` ink, `--duet-hair-2 6%` |
| Motion as response | 120/200/250/350 ms, one strong ease-out and its mirror; nothing past 250 ms on arrival | `app/src/lib/motion.ts`, mirrored in `styles.css` as `--duet-dur-*` |
| Content first | an empty screen is a sentence and three starters, not a form | `empty-state.tsx`, `first-day.tsx` |
| The mark alone | no lockup with a wordmark, no badge, no second logo | `components/brand/flag-mark.tsx`, drawn inline, colours read from the theme |

The floor that keeps this honest is contrast: both themes are checked at 4.5:1 or better, and the
two greys were darkened until they cleared it on the darkest ground they are set on. `#655d54` is
5.0:1 on the card; the tertiary grey that failed at 4.3:1 is gone.

What was refused: the borrowed gradients and glass that read as generic AI product, the vendor
greens and blues that would drag another company's identity in, and any second accent colour. A
design system is as much a list of what cannot be used as what can.

## 4. Branding discipline: the rules, and the one exception

The interface names exactly two things: **flag**, the product, and **Egytronic**, the maker.
Everything else — model vendors, runtime vendors, tool vendors — is invisible in surfaced copy, and
where a vendor's name is genuinely needed it is a configuration value in `.env`, not a sentence on a
screen.

The maker appears one way, `by Egytronic`, in mono and quiet, in exactly three places: under the
sign-in form, under the name in the menu sheet, and in Settings → About beside the product name. It
is a signature, not a second brand: never beside the mark, never in the display face, never in
anything a Bot writes. `docs/design-system.md` carries the rule; `components/brand/maker.tsx` is the
only component that draws it.

This is the shape most small software companies use, and it answers a real tension: a product called
flag should not look like a consultancy's slide deck, but a product with no maker cannot be traced
back to anyone who will answer for it.

## 5. Open ends

- **The key.** Free in three layers, licensed in one. When the install must be free forever, the
  local-runtime branch in `docs/running-for-free.md` is the path; it is not taken.
- **CopilotKit's own advice.** The app follows it closely (`copilotkit.runAgent` swallows failed
  runs; the app watches for the run that never started), and that behaviour is why the chat can say
  "it did not send" instead of hanging.
- **Model quality.** `qwen3:0.6b` answers, and at 522 MB it answers anywhere; being a reasoning
  model it also bills its thinking against `max_tokens`, so a tight budget returns an empty reply
  (measured in `docs/running-for-free.md`). A 7–8B model at Q4 is
  the smallest that reads like a colleague rather than a summary.
