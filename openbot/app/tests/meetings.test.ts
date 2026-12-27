import { describe, expect, test } from "bun:test";
import {
  isAllDay,
  meetingPrepAsk,
  meetingTime,
  nextMeeting,
} from "../src/lib/meetings/day";
import { readAnswer } from "../src/lib/meetings/queries";
import type { Meeting } from "../src/lib/meetings/types";

const meeting = (over: Partial<Meeting> = {}): Meeting => ({
  id: "e1",
  title: "Kiln delivery",
  start: "2026-12-24T09:00:00.000Z",
  end: "2026-12-24T09:30:00.000Z",
  ...over,
});

describe("a meeting's clock", () => {
  test("an event with a bare date has no clock, and says so", () => {
    const allDay = meeting({ start: "2026-12-24", end: "2026-12-25" });
    expect(isAllDay(allDay)).toBe(true);
    expect(meetingTime(allDay)).toBe("All day");
  });

  test("a timed event reads as a span, and survives a start that will not parse", () => {
    expect(meetingTime(meeting({ start: "not a date", end: "" }))).toBe("");
    expect(meetingTime(meeting({ end: "" }))).toBeTruthy();
  });
});

describe("the meeting to prepare for next", () => {
  const now = new Date("2026-12-24T08:00:00.000Z");

  test("is the first that has not started, in clock order", () => {
    const later = meeting({
      id: "later",
      start: "2026-12-24T15:00:00.000Z",
      end: "2026-12-24T15:30:00.000Z",
    });
    expect(nextMeeting([later, meeting()], now)?.id).toBe("e1");
  });

  test("all-day events are not a clock to catch", () => {
    const allDay = meeting({ id: "all-day", start: "2026-12-24" });
    expect(nextMeeting([allDay], now)).toBeNull();
  });

  test("nothing ahead is the answer when every meeting has started", () => {
    expect(
      nextMeeting([meeting()], new Date("2026-12-24T10:00:00Z")),
    ).toBeNull();
  });
});

describe("what Prepare sends", () => {
  test("names the meeting, then asks for the brief in the person's words", () => {
    const ask = meetingPrepAsk(
      meeting({
        location: "Studio",
        organizer: "ana@clay.example",
        attendees: ["ana@clay.example", "bo@clay.example"],
      }),
    );
    expect(ask).toContain("Meeting: Kiln delivery");
    expect(ask).toContain("Where: Studio");
    expect(ask).toContain("Invited: ana@clay.example, bo@clay.example");
    expect(ask.split("\n")).toHaveLength(6);
  });
});

describe("reading the route's three answers", () => {
  test("no calendar is an answer, not a failure", () => {
    expect(readAnswer({ connected: false })).toEqual({ connected: false });
  });

  test("a calendar that failed carries its own sentence", () => {
    expect(readAnswer({ connected: true, error: "No token." })).toEqual({
      connected: true,
      error: "No token.",
    });
  });

  test("a day is its meetings, and the zone and note when there are any", () => {
    expect(
      readAnswer({
        connected: true,
        timeZone: "Europe/London",
        note: "Zone unreadable.",
        meetings: [meeting()],
      }),
    ).toEqual({
      connected: true,
      timeZone: "Europe/London",
      note: "Zone unreadable.",
      meetings: [meeting()],
    });
  });

  test("a body in no known shape throws, rather than reading as an empty day", () => {
    expect(() => readAnswer(null)).toThrow();
    expect(() => readAnswer({ meetings: [] })).toThrow();
    expect(() => readAnswer({ connected: true })).toThrow();
  });
});
