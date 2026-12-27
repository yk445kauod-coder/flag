import { createFileRoute } from "@tanstack/react-router";
import { SessionsScreen } from "@/components/shell/sessions-screen";

/** Sessions: the runs under way right now, each opening its own conversation. */
export const Route = createFileRoute("/_authed/_app/sessions")({
  component: SessionsScreen,
});
