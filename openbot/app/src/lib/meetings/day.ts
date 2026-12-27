import type { Meeting } from "./types";

/*
 * How a meeting reads on a line, worked out away from the screen so the rules can be read and tested
 * without drawing anything.
 */

/**
 * An all-day event's start is a bare date: Google sends one when the event has no clock time. Matched
 * as a date rather than counted to ten characters, so a string that is merely ten long is not a day.
 */
export function isAllDay(meeting: Pick<Meeting, "start">): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(meeting.start);
}

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

/** "9:00 AM", or "All day" for an event that has no clock. A start that will not parse is blank. */
export function meetingClock(meeting: Pick<Meeting, "start">): string {
  if (isAllDay(meeting)) return "All day";
  const at = new Date(meeting.start);
  return Number.isNaN(at.getTime()) ? "" : clock.format(at);
}

/** "9:00 – 9:30 AM", or "All day". The end is left out when it is missing or unreadable. */
export function meetingTime(meeting: Pick<Meeting, "start" | "end">): string {
  const start = meetingClock(meeting);
  if (isAllDay(meeting)) return start;
  const end = meetingClock({ start: meeting.end });
  return end === "" ? start : `${clock.format(new Date(meeting.start))}–${end}`;
}

/**
 * The meeting to prepare for next: the first that has not started, else the one still running, else
 * none. All-day events are not a clock to catch, so they never win this.
 */
export function nextMeeting(
  meetings: readonly Meeting[],
  now: Date,
): Meeting | null {
  const timed = meetings
    .filter((meeting) => !isAllDay(meeting))
    .map((meeting) => ({ meeting, at: Date.parse(meeting.start) }))
    .filter((entry) => Number.isFinite(entry.at))
    .sort((a, b) => a.at - b.at);
  const ahead = timed.find((entry) => entry.at >= now.getTime());
  return ahead?.meeting ?? null;
}

/** What to tell the Bot when the person asks for a meeting's brief. */
export function meetingPrepAsk(meeting: Meeting): string {
  const facts = [
    `Meeting: ${meeting.title}`,
    `When: ${meetingTime(meeting)}`,
    ...(meeting.location ? [`Where: ${meeting.location}`] : []),
    ...(meeting.organizer ? [`Organiser: ${meeting.organizer}`] : []),
    ...(meeting.attendees && meeting.attendees.length > 0
      ? [`Invited: ${meeting.attendees.join(", ")}`]
      : []),
  ];
  return [
    ...facts,
    "Prepare me for it: what it is about, anything I owe anyone in it, the decision I should come with, and two questions worth asking. Read my mail and the web as needed, and cite what you read.",
  ].join("\n");
}
