import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppVariables } from "../auth/guards";
import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  type SearchStore,
} from "./store";

/**
 * `GET /api/search?q=…` — every message in the person's conversations that contains the words.
 *
 * A read, so there is nothing to authorize beyond being signed in: the store only ever reads the
 * threads mapped to this person's own channels.
 */
export function createSearchRoutes(
  store: SearchStore,
  /**
   * Absent where the route is mounted behind a gate that has already resolved the actor — the
   * `/api/*` middleware in app.ts. The handler still refuses a request with no actor, so a mount
   * that forgot both fails closed rather than searching as nobody.
   */
  requireUser?: MiddlewareHandler<{ Variables: AppVariables }>,
) {
  const routes = new Hono<{ Variables: AppVariables }>();

  if (requireUser) routes.use("/", requireUser);

  routes.get("/", async (context) => {
    const query = (new URL(context.req.url).searchParams.get("q") ?? "").trim();
    if (query.length < MIN_SEARCH_LENGTH)
      return context.json(
        {
          error: `Search for at least ${MIN_SEARCH_LENGTH} characters.`,
        },
        400,
      );
    if (query.length > MAX_SEARCH_LENGTH)
      return context.json(
        { error: `Search for at most ${MAX_SEARCH_LENGTH} characters.` },
        400,
      );

    try {
      const actor = context.var.actor;
      if (!actor) return context.json({ error: "Sign in to search." }, 401);
      return context.json({ search: await store.search(actor, query) });
    } catch (error) {
      console.error(
        JSON.stringify({
          type: "search-failed",
          error: String(error),
        }),
      );
      return context.json({ error: "Search is unavailable right now." }, 503);
    }
  });

  return routes;
}
