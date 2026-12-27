import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/components/brand/empty-state";
import { DuetIcon } from "@/components/duet/icons";
import { DuetCard, Row, SectionLabel } from "@/components/duet/kit";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  TASK_STATUS_LABEL,
  type TaskRecord,
  taskListQueryOptions,
} from "@/lib/tasks/queries";
import { ScreenScroll, ScreenTitle } from "./screen";

/*
 * Sessions: the work Flag has under way right now, and the door into each one.
 *
 * A task runs in a conversation of its own, on a computer, whether or not a screen is open — which is
 * what a session is here. Tasks lists them for what they need from the person; this lists the ones
 * still moving, so "what is going on" has an answer that is not a scroll through everything finished.
 *
 * A run that is waiting on the person is in both lists on purpose: it is still under way, and it is
 * still theirs to unblock.
 */

export function SessionsScreen() {
  const tasks = useQuery(taskListQueryOptions());
  const agents = useQuery(agentListQueryOptions());
  const byId = new Map((agents.data ?? []).map((agent) => [agent.id, agent]));
  const running = (tasks.data ?? [])
    .filter(
      (task) => task.status === "working" || task.status === "needs_input",
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <ScreenScroll>
      <ScreenTitle title="Sessions">
        What is running, and where to watch it.
      </ScreenTitle>
      {tasks.isPending ? (
        <p className="type-sub px-1 text-duet-ink-2">
          Looking for running work…
        </p>
      ) : tasks.error ? (
        <DuetCard className="p-4">
          <p className="type-sub text-duet-red" role="alert">
            {tasks.error.message}
          </p>
          <button
            className="type-sub mt-3 rounded-full bg-duet-tile px-3 py-1.5 font-semibold text-duet-ink"
            onClick={() => void tasks.refetch()}
            type="button"
          >
            Check again
          </button>
        </DuetCard>
      ) : running.length === 0 ? (
        <DuetCard>
          <EmptyState
            title="Nothing running"
            actions={
              <Link
                className="type-sub inline-flex h-10 items-center rounded-full bg-duet-black px-4 font-semibold text-duet-on-black"
                to="/"
              >
                Ask in Chat
              </Link>
            }
          >
            Work you start runs here while you do something else, and lands on
            Tasks when it is done.
          </EmptyState>
        </DuetCard>
      ) : (
        <>
          <section className="mt-4">
            <SectionLabel>Running</SectionLabel>
            <DuetCard className="p-0">
              {running.map((task) => (
                <Row
                  chevron
                  detail={detailOf(task)}
                  key={task.id}
                  leading={
                    <span className="grid size-8 place-items-center rounded-full bg-duet-tile text-duet-ink-2">
                      <DuetIcon name="tasks" size={18} />
                    </span>
                  }
                  link={({ className, children }) => (
                    <Link
                      className={className}
                      params={{ taskId: task.id }}
                      to="/tasks/$taskId"
                    >
                      {children}
                    </Link>
                  )}
                  meta={byId.get(task.botId)?.name}
                  title={task.title}
                />
              ))}
            </DuetCard>
          </section>
          <p className="type-caption mt-3 px-1 text-duet-ink-3">
            This list follows each run while it works.
          </p>
        </>
      )}
    </ScreenScroll>
  );
}

/** What the run is doing, in its own words where it has them: its next step, or the question. */
export function detailOf(task: TaskRecord): string {
  const label = TASK_STATUS_LABEL[task.status];
  const next = task.next?.trim();
  if (!next) return label;
  return task.status === "needs_input"
    ? `${label}: ${next}`
    : `${label} · ${next}`;
}
