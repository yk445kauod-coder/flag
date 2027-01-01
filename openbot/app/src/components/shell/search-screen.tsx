import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DuetIcon } from "@/components/duet/icons";
import { Row, SectionLabel } from "@/components/duet/kit";
import {
  MIN_SEARCH_LENGTH,
  type SearchMatch,
  searchQueryOptions,
} from "@/lib/search/queries";
import { ScreenScroll, ScreenTitle } from "./screen";

/*
 * Search, across everything the person has said and been told.
 *
 * One field and the matches under it, grouped by the conversation they came from, because that is
 * the question a search answers here: "where did we talk about this?" The matches are the server's
 * (server/src/search/routes.ts) — it reads the conversations themselves, since nothing is indexed
 * locally — so the screen's only job is to ask once the person has stopped typing and to say what
 * came back.
 */

/** How long the field waits after the last keystroke before it asks. */
const SETTLE_MS = 250;

export function SearchScreen() {
  const [typed, setTyped] = useState("");
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed.trim()), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const search = useQuery(searchQueryOptions(settled));
  const answer = search.data;

  const groups = useMemo(() => {
    const byChannel = new Map<
      string,
      { name: string; matches: SearchMatch[] }
    >();
    for (const match of answer?.matches ?? []) {
      const group = byChannel.get(match.channelId) ?? {
        name: match.channelName,
        matches: [],
      };
      group.matches.push(match);
      byChannel.set(match.channelId, group);
    }
    return [...byChannel.entries()];
  }, [answer]);

  const short = settled.length > 0 && settled.length < MIN_SEARCH_LENGTH;
  const empty =
    settled.length >= MIN_SEARCH_LENGTH && answer?.matches.length === 0;

  return (
    <ScreenScroll>
      <ScreenTitle title="Search">What you and your Bots said.</ScreenTitle>
      <div className="duet-glass flex h-11 items-center gap-2 rounded-full pr-1 pl-4 shadow-duet-glass">
        <DuetIcon className="text-duet-ink-3" name="search" size={18} />
        <input
          aria-label="Search your conversations"
          // biome-ignore lint/a11y/noAutofocus: the screen exists to be typed into.
          autoFocus
          className="type-sub min-w-0 flex-1 bg-transparent text-duet-ink outline-none placeholder:text-duet-ink-3"
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Search your conversations"
          // Not `type="search"`: that draws the browser's own clear button beside the one below.
          type="text"
          value={typed}
        />
        {typed ? (
          <button
            aria-label="Clear search"
            className="grid size-9 shrink-0 place-items-center rounded-full text-duet-ink-2 transition-colors hover:bg-duet-tile focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-duet-violet/40"
            onClick={() => setTyped("")}
            type="button"
          >
            <DuetIcon name="x" size={18} stroke={2.2} />
          </button>
        ) : null}
      </div>

      {settled.length === 0 ? (
        <p className="type-sub mt-6 px-1 text-duet-ink-2">
          {`Type at least ${MIN_SEARCH_LENGTH} characters. Everything you said in a conversation, and everything a Bot said back, is searched.`}
        </p>
      ) : short ? (
        <p className="type-sub mt-6 px-1 text-duet-ink-2">
          {`Keep going — ${MIN_SEARCH_LENGTH} characters at least.`}
        </p>
      ) : search.isPending ? (
        <p className="type-sub mt-6 px-1 text-duet-ink-2">Searching…</p>
      ) : search.error ? (
        <div className="mt-6 rounded-[22px] bg-duet-tile p-4">
          <p className="type-sub text-duet-ink">{search.error.message}</p>
          <button
            className="type-sub mt-2 font-semibold text-duet-ink underline underline-offset-4"
            onClick={() => void search.refetch()}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : empty ? (
        <p className="type-sub mt-6 px-1 text-duet-ink-2">
          {answer.considered === 0
            ? "There is nothing to search yet. Start a conversation and its words will be here."
            : answer.read === 0
              ? "No conversation could be read just now. Try again in a moment."
              : `Nothing said "${settled}" in the ${answer.read} conversation${
                  answer.read === 1 ? "" : "s"
                } searched.`}
        </p>
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          {groups.map(([channelId, group]) => (
            <section key={channelId}>
              <SectionLabel>{group.name}</SectionLabel>
              <div className="mt-1.5 flex flex-col gap-1">
                {group.matches.map((match) => (
                  <Row
                    detail={match.snippet}
                    key={`${channelId}:${match.messageId ?? match.snippet}`}
                    leading={
                      <DuetIcon
                        className="text-duet-ink-2"
                        name={match.role === "user" ? "chat" : "sparkle"}
                        size={18}
                      />
                    }
                    link={({ className, children }) => (
                      <Link
                        className={className}
                        params={{ channelId }}
                        to="/channels/$channelId"
                      >
                        {children}
                      </Link>
                    )}
                    title={match.role === "user" ? "You" : "Bot"}
                  />
                ))}
              </div>
            </section>
          ))}
          {answer?.truncated ? (
            <p className="type-sub px-1 text-duet-ink-3">
              These are the most recent matches in the conversations read so
              far. Narrow the words to see others.
            </p>
          ) : null}
        </div>
      )}
    </ScreenScroll>
  );
}
