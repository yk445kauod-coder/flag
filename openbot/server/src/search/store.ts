import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { AgentActor } from "../agents/profile-types";
import type { Database } from "../db/client";
import { channels, intelligenceChannelMappings } from "../db/schema";
import {
  messageId,
  messageRole,
  messageText,
  snippetAround,
} from "./message-text";

/**
 * A thread's messages, as the platform holds them.
 *
 * The same shape `copilot.ts` exposes as `history`: read through the runtime's own client, so a
 * search sees exactly the transcript the conversation screen would show.
 */
export type SearchHistory = (input: {
  threadId: string;
  actorId: string;
}) => Promise<readonly unknown[]>;

/** One message that contains the query. */
export type SearchMatch = {
  channelId: string;
  channelName: string;
  threadId: string;
  messageId: string | null;
  role: string | null;
  /** The words around the match, with an ellipsis where the message was cut. */
  snippet: string;
};

export type SearchResult = {
  query: string;
  matches: SearchMatch[];
  /**
   * How many conversations were in scope. Zero says the account has nothing to search yet, which is
   * a different thing to say than "everything was read and none of it matched".
   */
  considered: number;
  /** How many conversations were read, so a person can tell an empty result from an unreachable one. */
  read: number;
  /** Whether there was more to read than the limits allowed. */
  truncated: boolean;
};

/** Shortest query worth a round trip: one letter matches most conversations. */
export const MIN_SEARCH_LENGTH = 2;
/** Longest query accepted, so a pasted document is refused rather than used as a key. */
export const MAX_SEARCH_LENGTH = 120;

export type SearchStore = {
  search(actor: AgentActor, query: string): Promise<SearchResult>;
};

/**
 * Search across a person's conversations.
 *
 * There is no transcript in Postgres to index: messages live on the Intelligence platform, and the
 * mapping table is the only thing this deployment knows about which thread is which conversation.
 * So a search reads the conversations themselves, most recently used first, and stops at a ceiling
 * — a deployment with hundreds of channels would otherwise turn one search into hundreds of
 * platform calls. `read` and `truncated` in the answer say where it stopped.
 */
export function createSearchStore(
  database: Database,
  history: SearchHistory,
  options: {
    maxChannels?: number;
    maxMatches?: number;
    concurrency?: number;
  } = {},
): SearchStore {
  const maxChannels = options.maxChannels ?? 24;
  const maxMatches = options.maxMatches ?? 40;
  const concurrency = Math.max(1, options.concurrency ?? 4);

  return {
    async search(actor, raw) {
      const query = raw.trim();
      const needle = query.toLowerCase();

      const rows = await database
        .select({
          channelId: channels.id,
          channelName: channels.name,
          threadId: intelligenceChannelMappings.threadId,
        })
        .from(intelligenceChannelMappings)
        .innerJoin(
          channels,
          eq(channels.id, intelligenceChannelMappings.channelId),
        )
        .where(
          and(
            eq(intelligenceChannelMappings.userId, actor.id),
            isNull(channels.deletedAt),
          ),
        )
        .orderBy(
          desc(sql`coalesce(${channels.lastMessageAt}, ${channels.createdAt})`),
        )
        .limit(maxChannels);

      const found: SearchMatch[][] = rows.map(() => []);
      let foundCount = 0;
      let read = 0;

      /*
       * A few conversations at a time. Each worker writes only its own conversation's matches, which
       * are flattened in the order the conversations came back — most recently used first — so the
       * concurrency does not shuffle the answer. A conversation the platform refuses is skipped
       * rather than failing the search: one unreachable thread must not hide the other twenty-three.
       */
      let next = 0;
      const worker = async () => {
        while (next < rows.length && foundCount < maxMatches) {
          const index = next;
          next += 1;
          const row = rows[index];
          if (!row) continue;
          let messages: readonly unknown[];
          try {
            messages = await history({
              threadId: row.threadId,
              actorId: actor.id,
            });
          } catch {
            continue;
          }
          read += 1;
          for (const message of messages) {
            if (foundCount >= maxMatches) break;
            const text = messageText(message);
            if (!text.toLowerCase().includes(needle)) continue;
            foundCount += 1;
            found[index]?.push({
              channelId: row.channelId,
              channelName: row.channelName,
              threadId: row.threadId,
              messageId: messageId(message),
              role: messageRole(message),
              snippet: snippetAround(text, query),
            });
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, rows.length) }, worker),
      );

      const matches = found.flat();

      return {
        query,
        matches,
        considered: rows.length,
        read,
        truncated: rows.length === maxChannels || matches.length >= maxMatches,
      };
    },
  };
}
