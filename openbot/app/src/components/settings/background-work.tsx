import { IconPlayerPause } from "@tabler/icons-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PageRows, PageSection } from "@/components/layout/page-shell";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import {
  backgroundWorkQueryOptions,
  setBackgroundWorkMutationOptions,
} from "@/lib/proactive";
import { queryClient } from "@/query-client";

/**
 * The one switch over everything that runs without a message: check-ins, routines, and the morning
 * brief.
 *
 * Pausing does not stop a conversation or a task the person starts, and it does not unschedule
 * anything. It holds the work where it is, so resuming picks each routine up on its next pass and
 * the day's brief is still served if it had not gone out yet.
 */
export function BackgroundWorkSection() {
  const background = useQuery(backgroundWorkQueryOptions());
  const save = useMutation(setBackgroundWorkMutationOptions(queryClient));
  const paused = background.data?.paused ?? false;
  return (
    <PageSection
      description="Check-ins, routines and the morning brief. Pausing holds them until you resume; anything you start yourself still runs."
      title="Background work"
    >
      {background.error ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          Couldn't read whether background work is paused. Reload the page.
        </p>
      ) : (
        <PageRows>
          <Item size="sm">
            <ItemMedia variant="icon">
              <IconPlayerPause />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                {paused ? "Paused" : "Running in the background"}
              </ItemTitle>
              <ItemDescription>
                {paused
                  ? "Nothing starts on its own until you resume."
                  : "Your Bots check in, run routines and write a morning brief."}
              </ItemDescription>
            </ItemContent>
            <Switch
              aria-label="Pause background work"
              checked={paused}
              disabled={background.isPending || save.isPending}
              onCheckedChange={(checked) => save.mutate(checked)}
            />
          </Item>
        </PageRows>
      )}
    </PageSection>
  );
}
