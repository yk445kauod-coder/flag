/**
 * The words of one message, whichever shape the platform sent it in.
 *
 * Intelligence messages arrive as AG-UI messages: `content` is either the whole text or a list of
 * parts, where only `text` parts carry anything a person typed. Anything else — an image, a tool
 * call, a part type this file has not seen — contributes nothing rather than a `[object Object]`
 * that would match a search for "object".
 */
export function messageText(message: unknown): string {
  if (!message || typeof message !== "object") return "";
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    const { type, text } = part as { type?: unknown; text?: unknown };
    if (type === "text" && typeof text === "string") parts.push(text);
  }
  return parts.join(" ");
}

/** Who said it, from a message's `role`, or null when the message does not say. */
export function messageRole(message: unknown): string | null {
  if (!message || typeof message !== "object") return null;
  const role = (message as { role?: unknown }).role;
  return typeof role === "string" ? role : null;
}

/** The message's id, when it has one, so two matches in a thread can be told apart. */
export function messageId(message: unknown): string | null {
  if (!message || typeof message !== "object") return null;
  const id = (message as { id?: unknown }).id;
  return typeof id === "string" ? id : null;
}

/** Whitespace collapsed, so a snippet of a markdown reply reads as one line. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * The part of `text` around the first case-insensitive occurrence of `query`.
 *
 * A person searching "renewal" wants the sentence with "renewal" in it, not the first line of a
 * long reply, so the window opens `radius` characters before the match. An ellipsis marks each end
 * that was cut. A text that does not contain the query at all is returned from the start, which is
 * what a caller matching on something else — a channel's name — shows.
 */
export function snippetAround(
  text: string,
  query: string,
  radius = 70,
): string {
  const flat = oneLine(text);
  const at = query ? flat.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0)
    return flat.length > radius * 2 ? `${flat.slice(0, radius * 2)}…` : flat;
  const start = Math.max(0, at - radius);
  const end = Math.min(flat.length, at + query.length + radius);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}
