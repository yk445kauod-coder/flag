import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import { EmptyState } from "@/components/brand/empty-state";
import { DuetIcon } from "@/components/duet/icons";
import { DuetCard, Row, SectionLabel } from "@/components/duet/kit";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  type ComputerProfile,
  computerFleetQueryOptions,
} from "@/lib/computers/queries";
import { ScreenScroll, ScreenTitle } from "./screen";

/*
 * Computers: the machines the Bots work on, whether each is up, and a way into it.
 *
 * A Bot's computer is not a session somebody has to start: it is there whenever the Bot is, which is
 * what "Always on" means on the row. Picking one opens that Bot's screen with its computer beside it
 * (`/bot?agent=<id>&watch=1`), where watching, taking over and handing back all live — this screen is
 * the list, not a second place that would have to keep the same three doors.
 *
 * A deployment with no computer provider says so, and says what would give it one, rather than
 * drawing an empty list that reads like an outage.
 */

export function ComputersScreen() {
  const agents = useQuery(agentListQueryOptions());
  const fleet = useQuery(computerFleetQueryOptions());
  const navigate = useNavigate();
  const byBot = new Map(
    (fleet.data?.computers ?? []).map((computer) => [computer.botId, computer]),
  );
  const rows = (agents.data ?? []).map((agent) => ({
    agent,
    computer: byBot.get(agent.id) as ComputerProfile | undefined,
  }));

  return (
    <ScreenScroll>
      <ScreenTitle title="Computers">
        Where your Bots work, and what they are doing.
      </ScreenTitle>
      {agents.isPending || fleet.isPending ? (
        <p className="type-sub px-1 text-duet-ink-2">Checking the computers…</p>
      ) : fleet.error ? (
        <DuetCard className="p-4">
          <p className="type-sub text-duet-red" role="alert">
            {fleet.error.message}
          </p>
          <button
            className="type-sub mt-3 rounded-full bg-duet-tile px-3 py-1.5 font-semibold text-duet-ink"
            onClick={() => void fleet.refetch()}
            type="button"
          >
            Check again
          </button>
        </DuetCard>
      ) : rows.length === 0 ? (
        <DuetCard>
          <EmptyState title="No Bots yet">
            A computer comes with a Bot. Make one, and its computer appears
            here.
          </EmptyState>
        </DuetCard>
      ) : (
        <>
          <section className="mt-4">
            <SectionLabel>Bot computers</SectionLabel>
            <DuetCard className="p-0">
              {rows.map(({ agent, computer }) => (
                <Row
                  chevron
                  detail={livenessOf(computer)}
                  key={agent.id}
                  leading={
                    <AbstractAvatar id={agent.id} name={agent.name} size={32} />
                  }
                  link={({ className, children }) => (
                    <button
                      className={className}
                      onClick={() =>
                        void navigate({
                          to: "/bot",
                          search: { agent: agent.id, watch: true },
                        })
                      }
                      type="button"
                    >
                      {children}
                    </button>
                  )}
                  title={agent.name}
                />
              ))}
            </DuetCard>
          </section>
          <p className="type-caption mt-3 flex items-center gap-2 px-1 text-duet-ink-3">
            <DuetIcon name="clock" size={14} />
            Checked {clockAt(fleet.dataUpdatedAt)}
            <button
              className="font-semibold text-duet-ink-2 underline underline-offset-2"
              onClick={() => void fleet.refetch()}
              type="button"
            >
              Check again
            </button>
          </p>
          <section className="mt-5">
            <SectionLabel>Add one</SectionLabel>
            <DuetCard className="p-0">
              <Row
                chevron
                detail="A Bot brings a computer of its own"
                leading={<DuetIcon name="plus" size={20} />}
                link={({ className, children }) => (
                  <Link className={className} to="/bots" search={{ new: true }}>
                    {children}
                  </Link>
                )}
                title="Add a computer"
              />
            </DuetCard>
          </section>
        </>
      )}
    </ScreenScroll>
  );
}

/**
 * A computer's state in one line. "Always on" is the promise a Bot's computer makes, so it is said
 * as the fact it is; a computer that is not up says when it was checked instead of pretending it is
 * on its way.
 */
export function livenessOf(computer: ComputerProfile | undefined): string {
  if (computer === undefined) return "No computer for this Bot yet";
  if (computer.running) return "Always on";
  return "Off";
}

function clockAt(at: number): string {
  if (!at) return "just now";
  return new Date(at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
