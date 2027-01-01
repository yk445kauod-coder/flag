import { createFileRoute } from "@tanstack/react-router";
import { SearchScreen } from "@/components/shell/search-screen";

/** Search: everything said in a conversation, by the person or by a Bot. */
export const Route = createFileRoute("/_authed/_app/search")({
  component: SearchScreen,
});
