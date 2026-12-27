import { createFileRoute } from "@tanstack/react-router";
import { ComputersScreen } from "@/components/shell/computers-screen";

/** Computers: where the Bots work, and the door into each machine. */
export const Route = createFileRoute("/_authed/_app/computers")({
  component: ComputersScreen,
});
