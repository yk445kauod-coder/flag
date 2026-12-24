/**
 * Gemini 3 thought-signature shim.
 *
 * Gemini 3 models refuse a follow-up turn whose assistant `tool_calls` do not carry back the
 * `extra_content.google.thought_signature` the model returned with them ("Function call is missing
 * a thought_signature in functionCall parts"). A plain OpenAI client drops that field, so every
 * tool turn dies on the second request.
 *
 * This sits in front of Google's OpenAI-compatible endpoint, remembers each tool call's signature
 * by id, and re-attaches it on the way back in. Everything else is passed through untouched.
 *
 * Point OPENAI_BASE_URL at http://127.0.0.1:8899/v1beta/openai. In the image it starts as an s6
 * service (docker/s6/s6-rc.d/shim), so the same URL works there.
 */
// Configurable so the same file runs on a laptop and inside the deployment image.
const UPSTREAM = process.env.SHIM_UPSTREAM?.trim() || "https://generativelanguage.googleapis.com";
const PORT = Number(process.env.SHIM_PORT?.trim() || 8899);
const TTL_MS = 6 * 60 * 60 * 1000;
const MAX_SIGNATURES = 5000;

type Signature = { value: string; at: number };
const signatures = new Map<string, Signature>();

function remember(id: string | undefined, value: string | undefined) {
  if (!id || !value) return;
  if (signatures.size >= MAX_SIGNATURES) {
    const oldest = signatures.keys().next().value;
    if (oldest !== undefined) signatures.delete(oldest);
  }
  signatures.set(id, { value, at: Date.now() });
}

function signatureOf(toolCall: unknown): string | undefined {
  const extra = (toolCall as { extra_content?: { google?: { thought_signature?: string } } })
    ?.extra_content;
  return extra?.google?.thought_signature;
}

/**
 * Records a completed message's signatures and strips them from what the client sees.
 *
 * The signatures are Google's, not OpenAI's, and strict OpenAI clients (the Vercel AI SDK among
 * them) reject the unknown `extra_content` key with a type-validation error, which kills the whole
 * turn. The client never needs the value: this shim puts it back by tool-call id on the way in.
 */
function scrubMessage(message: unknown): boolean {
  const calls = (message as { tool_calls?: unknown[] })?.tool_calls;
  if (!Array.isArray(calls)) return false;
  let changed = false;
  for (const call of calls) {
    remember((call as { id?: string })?.id, signatureOf(call));
    if (call && "extra_content" in (call as Record<string, unknown>)) {
      delete (call as Record<string, unknown>).extra_content;
      changed = true;
    }
  }
  return changed;
}

/**
 * Re-attaches the signatures a request's assistant turns are missing, keyed by tool-call id, which
 * is what Google matches them on. Ids this shim never saw are left alone so the provider's own
 * error still reaches the caller.
 */
function inject(body: Record<string, unknown>) {
  const messages = body.messages;
  if (!Array.isArray(messages)) return;
  for (const message of messages) {
    const calls = (message as { tool_calls?: unknown[] })?.tool_calls;
    if (!Array.isArray(calls)) continue;
    for (const call of calls) {
      const id = (call as { id?: string })?.id;
      const known = id ? signatures.get(id) : undefined;
      if (!known || signatureOf(call)) continue;
      if (Date.now() - known.at > TTL_MS) {
        signatures.delete(id as string);
        continue;
      }
      (call as { extra_content?: unknown }).extra_content = {
        google: { thought_signature: known.value },
      };
    }
  }
}

/** Reads one SSE line and records the tool calls it starts or continues. */
function rememberStreamChunk(line: string, partial: Map<number, { id?: string }>) {
  if (!line.startsWith("data:")) return;
  const payload = line.slice(5).trim();
  if (!payload || payload === "[DONE]") return;
  let chunk: {
    choices?: { delta?: { tool_calls?: { index?: number; id?: string; extra_content?: unknown }[] } }[];
  };
  try {
    chunk = JSON.parse(payload);
  } catch {
    return;
  }
  for (const choice of chunk.choices ?? []) {
    for (const call of choice.delta?.tool_calls ?? []) {
      const index = call.index ?? 0;
      const seen = partial.get(index) ?? {};
      if (call.id) seen.id = call.id;
      const signature = signatureOf(call);
      if (signature) remember(seen.id, signature);
      partial.set(index, seen);
    }
  }
}

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  idleTimeout: 255,
  async fetch(request) {
    const url = new URL(request.url);
    const target = UPSTREAM + url.pathname + url.search;

    const headers = new Headers(request.headers);
    headers.set("host", new URL(UPSTREAM).host);
    headers.delete("accept-encoding");
    headers.delete("content-length");

    let body = request.body;
    let streamed = false;
    if (request.method === "POST" && url.pathname.endsWith("/chat/completions")) {
      const parsed = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (parsed) {
        inject(parsed);
        streamed = parsed.stream === true;
        body = JSON.stringify(parsed);
      }
    }

    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : body,
    });

    const out = new Headers(upstream.headers);
    out.delete("content-encoding");
    out.delete("content-length");

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!upstream.body) return new Response(null, { status: upstream.status, headers: out });

    if (!streamed || !contentType.includes("event-stream")) {
      const text = await upstream.text();
      let body = text;
      if (upstream.ok) {
        try {
          const parsed = JSON.parse(text);
          let changed = false;
          for (const choice of parsed.choices ?? []) {
            if (scrubMessage(choice.message)) changed = true;
          }
          if (changed) body = JSON.stringify(parsed);
        } catch {
          /* not JSON: pass it through as it came */
        }
      }
      return new Response(body, { status: upstream.status, headers: out });
    }

    // Streamed: rewrite each event as it arrives, recording signatures and stripping them.
    const partial = new Map<number, { id?: string }>();
    const callIndexes = new Map<number, number>();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = "";
    const rewrite = (line: string): string => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return line;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") return line;
      let parsed: { choices?: { delta?: { tool_calls?: unknown[] } }[] };
      try {
        parsed = JSON.parse(payload);
      } catch {
        return line;
      }
      rememberStreamChunk(trimmed, partial);
      let changed = false;
      for (const [choiceIndex, choice] of (parsed.choices ?? []).entries()) {
        for (const call of choice.delta?.tool_calls ?? []) {
          if (!call) continue;
          const entry = call as Record<string, unknown>;
          if ("extra_content" in entry) {
            delete entry.extra_content;
            changed = true;
          }
          // Gemini omits the per-fragment `index` OpenAI streams carry; a strict client reads it as
          // the position of the call within the message, and rejects the chunk without it.
          if (typeof entry.index !== "number") {
            const seen = callIndexes.get(choiceIndex) ?? -1;
            const next = entry.id ? seen + 1 : Math.max(seen, 0);
            callIndexes.set(choiceIndex, next);
            entry.index = next;
            changed = true;
          }
        }
      }
      return changed ? `data: ${JSON.stringify(parsed)}` : line;
    };
    const transformed = upstream.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          buffer += decoder.decode(chunk, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline >= 0) {
            const line = buffer.slice(0, newline);
            buffer = buffer.slice(newline + 1);
            controller.enqueue(encoder.encode(rewrite(line) + "\n"));
            newline = buffer.indexOf("\n");
          }
        },
        flush(controller) {
          if (buffer) controller.enqueue(encoder.encode(rewrite(buffer)));
        },
      }),
    );
    return new Response(transformed, { status: upstream.status, headers: out });
  },
});

console.log(`gemini thought-signature shim on http://127.0.0.1:${server.port}`);
