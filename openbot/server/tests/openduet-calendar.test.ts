import { describe, expect, test } from "bun:test";
import type { AuthenticatedActor } from "../src/auth/guards";
import { CALENDAR_LIST } from "../src/openduet/brief";
import { createCalendarRoutes, meetingsFrom } from "../src/openduet/calendar";
import type { PluginStore } from "../src/plugins/plugin-store";

/** The connector's answer, as `google-workspace-rest.ts` shapes it. */
const ANSWER = JSON.stringify({
  timeZone: "Europe/London",
  events: [
    {
      id: "e1",
      summary: "Kiln delivery",
      start: "2026-12-24T09:00:00Z",
      end: "2026-12-24T09:30:00Z",
      location: "Studio",
      organizer: "ana@clay.example",
      attendees: ["ana@clay.example", "bo@clay.example"],
      status: "confirmed",
    },
    {
      id: "e2",
      summary: "Holiday",
      start: "2026-12-24",
      end: "2026-12-25",
      attendees: [],
      status: "confirmed",
    },
    {
      id: "e3",
      summary: "Cancelled firing",
      start: "2026-12-24T11:00:00Z",
      end: "2026-12-24T12:00:00Z",
      status: "cancelled",
    },
    {
      id: "e4",
      summary: "(no title)",
      start: "2026-12-24T15:00:00Z",
      end: "2026-12-24T15:15:00Z",
      status: "tentative",
    },
  ],
});

describe("today's meetings, read out of the connector", () => {
  test("keeps what the screen draws, and the zone the day was read in", () => {
    const read = meetingsFrom(ANSWER);
    expect(read?.timeZone).toBe("Europe/London");
    expect(read?.meetings).toEqual([
      {
        id: "e1",
        title: "Kiln delivery",
        start: "2026-12-24T09:00:00Z",
        end: "2026-12-24T09:30:00Z",
        location: "Studio",
        organizer: "ana@clay.example",
        attendees: ["ana@clay.example", "bo@clay.example"],
      },
      {
        id: "e2",
        title: "Holiday",
        start: "2026-12-24",
        end: "2026-12-25",
        attendees: [],
      },
      {
        id: "e4",
        title: "(no title)",
        start: "2026-12-24T15:00:00Z",
        end: "2026-12-24T15:15:00Z",
      },
    ]);
  });

  test("a cancelled event is not a meeting to prepare for", () => {
    const read = meetingsFrom(ANSWER);
    expect(read?.meetings.some((meeting) => meeting.id === "e3")).toBe(false);
  });

  test("an event with no start is dropped rather than drawn at the epoch", () => {
    const read = meetingsFrom(
      JSON.stringify({
        events: [
          { id: "e5", summary: "No clock", start: "", end: "" },
          { id: "e6", summary: "Fine", start: "2026-12-24T10:00:00Z" },
        ],
      }),
    );
    expect(read?.meetings.map((meeting) => meeting.id)).toEqual(["e6"]);
    expect(read && "timeZone" in read).toBe(false);
  });

  test("the connector's note about the zone is carried, not swallowed", () => {
    const read = meetingsFrom(
      JSON.stringify({
        timeZone: "UTC",
        note: "Your calendar's time zone could not be read.",
        events: [],
      }),
    );
    expect(read?.note).toBe("Your calendar's time zone could not be read.");
  });

  test("text that is not the connector's answer is not a day with no meetings", () => {
    expect(meetingsFrom("not json")).toBeNull();
    expect(meetingsFrom("null")).toBeNull();
    expect(meetingsFrom(JSON.stringify({ events: "none" }))).toBeNull();
  });
});

/** A plugin store whose one granted tool answers with `answer`, or throws `refusal` instead. */
function storeWith(options: {
  granted: boolean;
  answer?: { text: string; isError: boolean };
  refusal?: string;
}) {
  const calls: unknown[] = [];
  const store = {
    listForAgent: async () => ({
      tools: options.granted
        ? [{ ref: CALENDAR_LIST, name: "calendar_list_events" }]
        : [],
      skills: [],
    }),
    callTool: async (input: unknown) => {
      calls.push(input);
      if (options.refusal) throw new Error(options.refusal);
      return options.answer ?? { text: "{}", isError: true };
    },
  };
  return { store: store as unknown as PluginStore, calls };
}

const requireUser = async (context: never, next: () => Promise<void>) => {
  (context as { set: (key: string, value: unknown) => void }).set("actor", {
    id: "person-1",
  } as AuthenticatedActor);
  await next();
};

function request(
  options: Parameters<typeof storeWith>[0],
  bot: string | null = "openduet",
) {
  const { store, calls } = storeWith(options);
  const routes = createCalendarRoutes(
    store,
    requireUser as unknown as Parameters<typeof createCalendarRoutes>[1],
  );
  const query = bot === null ? "" : `?bot=${encodeURIComponent(bot)}`;
  return {
    calls,
    answer: async () =>
      routes.request(`/today${query}`) as unknown as Promise<Response>,
  };
}

describe("the calendar route", () => {
  test("a Bot with no calendar grant is told so, and nothing is called", async () => {
    const { calls, answer } = request({ granted: false });
    const response = await answer();
    expect(await response.json()).toEqual({ connected: false });
    expect(calls).toHaveLength(0);
  });

  test("the call goes out as the person, through the grant's own ref", async () => {
    const { calls, answer } = request({
      granted: true,
      answer: { text: ANSWER, isError: false },
    });
    const body = (await (await answer()).json()) as {
      connected: boolean;
      meetings: unknown[];
    };
    expect(body.connected).toBe(true);
    expect(body.meetings).toHaveLength(3);
    expect(calls).toEqual([
      {
        ref: CALENDAR_LIST,
        args: {},
        botId: "openduet",
        actorId: "person-1",
      },
    ]);
  });

  test("a refusal from the connector is the sentence the screen shows", async () => {
    const { answer } = request({
      granted: true,
      answer: { text: "Google Calendar said no.", isError: true },
    });
    expect(await (await answer()).json()).toEqual({
      connected: true,
      error: "Google Calendar said no.",
    });
  });

  test("a thrown refusal is a moment that failed, not a day with no meetings", async () => {
    const { answer } = request({
      granted: true,
      refusal: "Refused. The connection expired.",
    });
    expect(await (await answer()).json()).toEqual({
      connected: true,
      error: "Refused. The connection expired.",
    });
  });

  test("an answer in a shape nobody knows is refused out loud", async () => {
    const { answer } = request({
      granted: true,
      answer: { text: "<html>", isError: false },
    });
    expect(await (await answer()).json()).toEqual({
      connected: true,
      error: "The calendar answered in a shape this screen does not know.",
    });
  });

  test("no Bot named is a 400, before any grant is read", async () => {
    const { calls, answer } = request({ granted: true }, null);
    const response = await answer();
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
