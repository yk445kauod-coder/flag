import { createFileRoute } from "@tanstack/react-router";
import { MeetingPrepScreen } from "@/components/shell/meeting-prep-screen";

/** Meeting prep: today's calendar, meeting by meeting, each with a brief to start. */
export const Route = createFileRoute("/_authed/_app/meeting-prep")({
  component: MeetingPrepScreen,
});
