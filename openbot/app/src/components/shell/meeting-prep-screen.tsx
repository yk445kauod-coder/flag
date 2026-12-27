import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { DuetIcon } from "@/components/duet/icons";
import { DuetCard, Row, SectionLabel } from "@/components/duet/kit";
import { primaryBot } from "@/lib/agents/primary-bot";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { meetingClock, meetingPrepAsk, meetingTime } from "@/lib/meetings/day";
import { meetingKeys, todayMeetingsQueryOptions } from "@/lib/meetings/queries";
import type { Meeting } from "@/lib/meetings/types";
import { NewTaskSheet } from "./new-task-sheet";
import { ScreenScroll, ScreenTitle } from "./screen";

/*
 * Meeting prep: today, meeting by meeting, with what Flag would read before each one.
 *
 * The calendar is the person's own, reached through their Bot and only under that Bot's grants
 * (`server/src/openduet/calendar.ts`), so a meeting appears here only if the Bot may see it. What
 * "Prepare" starts is a task of its own — a conversation that reads the mail around the meeting and
 * says what to come with — rather than a list this screen invents.
 *
 * Where there is no calendar, the screen says which of the two reasons it is: nothing connected and
 * granted, or a calendar that could not be read just now. Both are answered with a next step, and
 * neither is drawn as an empty day.
 */

export function MeetingPrepScreen() {
  const agents = useQuery(agentListQueryOptions());
  const bot = primaryBot(agents.data);
  const meetings = useQuery(todayMeetingsQueryOptions(bot?.id ?? null));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [preparing, setPreparing] = useState<Meeting | null>(null);
  const answer = meetings.data;

  return (
    <>
      <ScreenScroll>
        <ScreenTitle title="Meeting prep">
          Today, meeting by meeting.
        </ScreenTitle>
        {bot === undefined ? null : meetings.isPending ? (
          <p className="type-sub px-1 text-duet-ink-2">
            Reading your calendar…
          </p>
        ) : meetings.error ? (
          <Notice
            alert
            line={meetings.error.message}
            onCheckAgain={() => void meetings.refetch()}
          />
        ) : answer === undefined ? null : answer.connected === false ? (
          <DuetCard>
            <EmptyState
              title="No calendar yet"
              actions={
                <Link
                  className="type-sub inline-flex h-10 items-center rounded-full bg-duet-black px-4 font-semibold text-duet-on-black"
                  to="/connections"
                >
                  Connect Google Calendar
                </Link>
              }
            >
              {`${bot?.name ?? "Flag"} can only prep meetings in a calendar it can read. Connect
              Google Calendar here, then give ${bot?.name ?? "it"} the calendar action under
              Skills and access.`}
            </EmptyState>
          </DuetCard>
        ) : "error" in answer ? (
          <Notice
            alert
            line={answer.error}
            onCheckAgain={() => void meetings.refetch()}
          />
        ) : answer.meetings.length === 0 ? (
          <DuetCard>
            <EmptyState title="Nothing left today">
              No more meetings on your calendar today. One still ahead appears
              here as soon as it is added.
            </EmptyState>
          </DuetCard>
        ) : (
          <>
            <section className="mt-4">
              <SectionLabel>Today</SectionLabel>
              <DuetCard className="p-0">
                {answer.meetings.map((meeting) => (
                  <Row
                    detail={detailOf(meeting)}
                    key={meeting.id}
                    leading={<MeetingClock meeting={meeting} />}
                    trailing={
                      <button
                        className="type-label rounded-full bg-duet-tile px-3 py-1.5 font-semibold text-duet-ink"
                        onClick={() => setPreparing(meeting)}
                        type="button"
                      >
                        Prepare
                      </button>
                    }
                    title={meeting.title}
                  />
                ))}
              </DuetCard>
            </section>
            {answer.note ? (
              <p className="type-caption mt-3 px-1 text-duet-ink-2">
                {answer.note}
              </p>
            ) : null}
            <p className="type-caption mt-3 px-1 text-duet-ink-3">
              A brief is a task: it reads the mail around the meeting and says
              what to come with.
            </p>
            <CheckAgain
              at={meetings.dataUpdatedAt}
              onCheckAgain={() => {
                void queryClient.invalidateQueries({
                  queryKey: meetingKeys.all,
                });
              }}
            />
          </>
        )}
      </ScreenScroll>
      {bot && preparing ? (
        <NewTaskSheet
          bot={bot}
          instructionPrefix={meetingPrepAsk(preparing)}
          onAdded={() => {
            setPreparing(null);
            void navigate({ to: "/tasks" });
          }}
          onClose={() => setPreparing(null)}
          question={`Prepare ${preparing.title}`}
          starter="Before this meeting, I need …"
        />
      ) : null}
    </>
  );
}

/** The time of day, in the data face, so a column of them lines up. */
function MeetingClock({ meeting }: { meeting: Meeting }) {
  return (
    <span className="type-data text-[13px] text-duet-ink-2 tabular-nums">
      {meetingClock(meeting)}
    </span>
  );
}

function detailOf(meeting: Meeting): string {
  const where = meeting.location ? [meeting.location] : [];
  const who = meeting.attendees?.length
    ? [`${meeting.attendees.length} invited`]
    : [];
  return [...[meetingTime(meeting), ...where], ...who].join(" · ");
}

/** What could not be read, and the one thing to do about it. */
function Notice({
  line,
  onCheckAgain,
  alert = false,
}: {
  line: string;
  onCheckAgain: () => void;
  alert?: boolean;
}) {
  return (
    <DuetCard className="p-4">
      <p
        className={
          alert ? "type-sub text-duet-red" : "type-sub text-duet-ink-2"
        }
        role={alert ? "alert" : undefined}
      >
        {line}
      </p>
      <button
        className="type-sub mt-3 rounded-full bg-duet-tile px-3 py-1.5 font-semibold text-duet-ink"
        onClick={onCheckAgain}
        type="button"
      >
        Check again
      </button>
    </DuetCard>
  );
}

/** "8:30 AM", the time a read happened. */
function clockAt(at: number): string {
  if (!at) return "just now";
  return new Date(at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** When it was read, and a way to read it again: the same line Computers carries. */
function CheckAgain({
  at,
  onCheckAgain,
}: {
  at: number;
  onCheckAgain: () => void;
}) {
  return (
    <p className="type-caption mt-4 flex items-center gap-2 px-1 text-duet-ink-3">
      <DuetIcon name="clock" size={14} />
      Checked {clockAt(at)}
      <button
        className="font-semibold text-duet-ink-2 underline underline-offset-2"
        onClick={onCheckAgain}
        type="button"
      >
        Check again
      </button>
    </p>
  );
}
