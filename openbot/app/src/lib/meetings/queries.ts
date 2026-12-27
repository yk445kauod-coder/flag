import { queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/client";
import {
  MEETINGS_TODAY_PATH,
  type Meeting,
  type MeetingsAnswer,
} from "./types";

export type { Meeting, MeetingsAnswer } from "./types";

const FALLBACK = "Today's calendar could not be read.";

export const meetingKeys = {
  all: ["meetings"] as const,
  today: (botId: string) => ["meetings", "today", botId] as const,
};

/**
 * The answer is three different facts in one shape (`types.ts`), so it is read back by hand rather
 * than through `client`'s envelope: an envelope key would have to exist for all three, and
 * "no calendar reached this Bot" is an answer, not a failure to throw.
 */
export function readAnswer(body: unknown): MeetingsAnswer {
  if (body === null || typeof body !== "object") throw new Error(FALLBACK);
  const answer = body as {
    connected?: unknown;
    error?: unknown;
    meetings?: unknown;
    note?: unknown;
    timeZone?: unknown;
  };
  if (answer.connected === false) return { connected: false };
  if (answer.connected !== true) throw new Error(FALLBACK);
  if (typeof answer.error === "string")
    return { connected: true, error: answer.error };
  if (!Array.isArray(answer.meetings)) throw new Error(FALLBACK);
  return {
    connected: true,
    ...(typeof answer.timeZone === "string"
      ? { timeZone: answer.timeZone }
      : {}),
    ...(typeof answer.note === "string" && answer.note !== ""
      ? { note: answer.note }
      : {}),
    meetings: answer.meetings as Meeting[],
  };
}

/**
 * Today's meetings, read through one Bot.
 *
 * Held for a minute: a day's calendar does not change between two glances at it, and the screen has
 * its own "Check again" for when it has. A Bot the screen has not resolved yet is not asked at all,
 * because the route needs one to say whose grants to read.
 */
export function todayMeetingsQueryOptions(botId: string | null) {
  return queryOptions({
    queryKey: meetingKeys.today(botId ?? ""),
    enabled: botId !== null,
    staleTime: 60_000,
    queryFn: async (): Promise<MeetingsAnswer> => {
      const response = await client(
        `${MEETINGS_TODAY_PATH}?bot=${encodeURIComponent(botId ?? "")}`,
        { fallback: FALLBACK },
      );
      return readAnswer(await response.json().catch(() => null));
    },
  });
}
