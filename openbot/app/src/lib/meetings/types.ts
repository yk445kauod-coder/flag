/**
 * Today, as Meeting prep reads it: the calendar the person connected, read through the Bot they
 * chose, under that Bot's own grants (`server/src/openduet/calendar.ts`).
 *
 * Three answers, and they are different facts: no calendar reached this Bot at all, a calendar was
 * asked and could not be read this moment, or today's meetings. The screen offers a different next
 * step for each, so the shape keeps them apart rather than flattening both failures into "no
 * meetings", which is a fact about none of them.
 */
export type Meeting = {
  id: string;
  title: string;
  /** A date-time, or a bare date for an all-day event. */
  start: string;
  end: string;
  location?: string;
  organizer?: string;
  attendees?: string[];
};

export type MeetingsAnswer =
  | { connected: false }
  | { connected: true; error: string }
  | {
      connected: true;
      timeZone?: string;
      /** Said when the day was read in a zone the calendar did not name. */
      note?: string;
      meetings: Meeting[];
    };

export const MEETINGS_TODAY_PATH = "/api/openduet/calendar/today";
