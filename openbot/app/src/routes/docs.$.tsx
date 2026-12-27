import { createFileRoute } from "@tanstack/react-router";
import { GuideBody } from "@/components/docs/guide-body";

/** `/docs/<path>`: the guides this build ships, drawn by the app rather than handed to a browser. */
export const Route = createFileRoute("/docs/$")({
  component: GuidePage,
});

function GuidePage() {
  const { _splat: path } = Route.useParams();
  return <GuideBody path={path ?? ""} />;
}
