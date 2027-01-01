import { queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/client";

/*
 * Search across the person's conversations (server/src/search/routes.ts).
 *
 * Transcripts live on the Intelligence platform, so the server reads the conversations themselves —
 * most recent first, up to a ceiling — and answers with the messages that contain the words. Nothing
 * is indexed locally, which is why a search is a request and not a filter over a list this app
 * already has.
 */

/** One message that contains the words searched for. */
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
  /** How many conversations were in scope: zero means there is nothing to search yet. */
  considered: number;
  /** How many conversations were read. */
  read: number;
  /** Whether there was more history than the server's ceiling allowed it to read. */
  truncated: boolean;
};

/** Shortest query worth sending: the server refuses anything shorter with a 400. */
export const MIN_SEARCH_LENGTH = 2;

export const searchKeys = {
  all: ["search"] as const,
  query: (query: string) => ["search", query] as const,
};

/**
 * A search, run only once there are enough letters to mean something.
 *
 * Disabled below the minimum rather than sent and refused: a person typing "r" would otherwise watch
 * an error appear under the field on every first keystroke. The screen debounces the value it passes
 * here, so the query key changes at most every few hundred milliseconds.
 */
export const searchQueryOptions = (query: string) =>
  queryOptions({
    queryKey: searchKeys.query(query),
    queryFn: (): Promise<SearchResult> =>
      client<SearchResult>(
        `/api/search?q=${encodeURIComponent(query.trim())}`,
        "search",
        { fallback: "Couldn't search your conversations just now." },
      ),
    enabled: query.trim().length >= MIN_SEARCH_LENGTH,
    staleTime: 30_000,
  });
