import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables } from "../auth/guards";
import type { PluginStore } from "../plugins/store";
import { CALENDAR_LIST } from "./brief";

/*
 * Today's calendar, for Meeting prep.
 *
 * The brief tool reads the calendar through the same plugin store a Bot does, as the person, under
 * that Bot's grant: a screen may show a person nothing their Bot was not given. So this route reads
 * the grant, calls `calendar_list_events` for today, and answers with the events or with the honest
 * reason there are none — not connected, not granted, or the vendor's own refusal.
 *
 * Its day is the calendar's own: the connector ends the window at midnight where the person's
 * calendar says they are, which is the reason to route through it rather than date arithmetic here.
 */

/** One meeting, in the connector's shape, as the screen draws it. */
export type Meeting = {
  id: string;
  title: string;
  start: string;
  end: string;
  location?: string;
  organizer?: string;
  attendees?: string[];
};

/**
 * What the screen is told. `connected: false` is a fact about the deployment (no calendar granted to
 * this Bot, or nobody has connected one), and `error` is a fact about this moment (the vendor
 * refused, the network failed): the screen offers different next steps for each.
 */
export type MeetingsAnswer =
  | { connected: false }
  | { connected: true; error: string }
  | {
      connected: true;
      timeZone?: string;
      /** Said when the day was read in a zone the calendar did not name, in the connector's words. */
      note?: string;
      meetings: Meeting[];
    };

/** The events the connector answered, read out of its JSON, ignoring anything it did not shape. */
export function meetingsFrom(text: string): {
  meetings: Meeting[];
  timeZone?: string;
  note?: string;
} | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (body === null || typeof body !== "object") return null;
  const { events, timeZone, note } = body as {
    events?: unknown;
    timeZone?: unknown;
    note?: unknown;
  };
  if (!Array.isArray(events)) return null;
  const meetings: Meeting[] = [];
  for (const event of events) {
    if (event === null || typeof event !== "object") continue;
    const row = event as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const title = typeof row.summary === "string" ? row.summary : "";
    const start = typeof row.start === "string" ? row.start : "";
    const end = typeof row.end === "string" ? row.end : "";
    // An event with no start is a shape this screen cannot place on a day.
    if (start === "" || id === "") continue;
    if (row.status === "cancelled") continue;
    meetings.push({
      id,
      title: title === "" ? "(no title)" : title,
      start,
      end,
      ...(typeof row.location === "string" && row.location !== ""
        ? { location: row.location }
        : {}),
      ...(typeof row.organizer === "string" && row.organizer !== ""
        ? { organizer: row.organizer }
        : {}),
      ...(Array.isArray(row.attendees)
        ? {
            attendees: row.attendees.filter(
              (email): email is string => typeof email === "string",
            ),
          }
        : {}),
    });
  }
  return {
    meetings,
    ...(typeof timeZone === "string" ? { timeZone } : {}),
    ...(typeof note === "string" && note !== "" ? { note } : {}),
  };
}

/** `/api/openduet/calendar`: today's meetings, as Meeting prep reads them. */
export function createCalendarRoutes(
  store: PluginStore,
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
) {
  const routes = new Hono<{ Variables: AppVariables }>();
  routes.use("*", requireUser);

  routes.get("/today", async (context) => {
    const botId = context.req.query("bot");
    if (!botId)
      return context.json({ error: "Name the Bot to read with." }, 400);

    const granted = await store.listForAgent(botId);
    const tool = granted.tools.find(
      (candidate) => candidate.ref === CALENDAR_LIST,
    );
    if (!tool)
      return context.json({ connected: false } satisfies MeetingsAnswer);

    let answer: { text: string; isError: boolean };
    try {
      answer = await store.callTool({
        ref: tool.ref,
        args: {},
        botId,
        actorId: context.var.actor.id,
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message !== ""
          ? error.message
          : "The calendar could not be read.";
      return context.json({
        connected: true,
        error: message,
      } satisfies MeetingsAnswer);
    }

    const read = answer.isError ? null : meetingsFrom(answer.text);
    if (!read)
      return context.json({
        connected: true,
        error: answer.isError
          ? answer.text.trim() || "The calendar could not be read."
          : "The calendar answered in a shape this screen does not know.",
      } satisfies MeetingsAnswer);

    return context.json({
      connected: true,
      ...(read.timeZone ? { timeZone: read.timeZone } : {}),
      ...(read.note ? { note: read.note } : {}),
      meetings: read.meetings,
    } satisfies MeetingsAnswer);
  });

  return routes;
}
