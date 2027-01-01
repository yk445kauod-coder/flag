import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AgentActor } from "../src/agents/profile-types";
import { createApp } from "../src/app";
import type { AppVariables } from "../src/auth/guards";
import { loadConfig } from "../src/config";
import { createDatabase } from "../src/db/client";
import { channels, intelligenceChannelMappings, users } from "../src/db/schema";
import { createSearchRoutes } from "../src/search/routes";
import {
  createSearchStore,
  type SearchHistory,
  type SearchStore,
} from "../src/search/store";
import { TEST_POOL, testDatabaseUrl } from "./support/database";
import { testEnvironment } from "./support/environment";

const database = createDatabase(testDatabaseUrl(), TEST_POOL);

const prefix = `search-${randomUUID()}`;
const userIds: string[] = [];
const channelIds: string[] = [];

afterEach(async () => {
  for (const channelId of channelIds.splice(0)) {
    await database
      .delete(intelligenceChannelMappings)
      .where(eq(intelligenceChannelMappings.channelId, channelId));
    await database.delete(channels).where(eq(channels.id, channelId));
  }
  for (const userId of userIds.splice(0)) {
    await database.delete(users).where(eq(users.id, userId));
  }
});

afterAll(async () => {
  // The pool belongs to the process, not the file: every suite shares one.
  await database.$client.end({ timeout: 5 });
});

async function person(): Promise<AgentActor> {
  const id = `${prefix}-user-${randomUUID()}`;
  await database.insert(users).values({
    id,
    email: `${id}@example.test`,
    name: "Search Person",
  });
  userIds.push(id);
  return {
    id,
    email: `${id}@example.test`,
    name: "Search Person",
  } as AgentActor;
}

async function conversation(
  actor: AgentActor,
  name: string,
  threadId: string,
  lastMessageAt: Date | null,
): Promise<string> {
  const id = `${prefix}-channel-${randomUUID()}`;
  await database.insert(channels).values({
    id,
    name,
    description: "",
    lastMessageAt,
  });
  await database
    .insert(intelligenceChannelMappings)
    .values({ userId: actor.id, channelId: id, threadId });
  channelIds.push(id);
  return id;
}

const message = (role: string, text: string, id = randomUUID()) => ({
  id,
  role,
  content: text,
});

describe("search across conversations", () => {
  test("finds a message and says which conversation it came from", async () => {
    const actor = await person();
    const lease = await conversation(
      actor,
      "Lease",
      "thread-lease",
      new Date(),
    );
    const history: SearchHistory = async ({ threadId }) =>
      threadId === "thread-lease"
        ? [
            message("user", "When does the lease renew?"),
            message("assistant", "The lease renews on 1 March."),
          ]
        : [];

    const result = await createSearchStore(database, history).search(
      actor,
      "renews",
    );

    expect(result.read).toBe(1);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatchObject({
      channelId: lease,
      channelName: "Lease",
      role: "assistant",
      snippet: "The lease renews on 1 March.",
    });
  });

  test("ignores another person's conversations", async () => {
    const mine = await person();
    const theirs = await person();
    await conversation(theirs, "Theirs", "thread-theirs", new Date());
    const history: SearchHistory = async () => [
      message("user", "the renewal is theirs"),
    ];

    const result = await createSearchStore(database, history).search(
      mine,
      "renewal",
    );

    expect(result.read).toBe(0);
    expect(result.matches).toHaveLength(0);
  });

  test("skips a deleted conversation", async () => {
    const actor = await person();
    const gone = await conversation(actor, "Gone", "thread-gone", new Date());
    await database
      .update(channels)
      .set({ deletedAt: new Date() })
      .where(eq(channels.id, gone));
    const history: SearchHistory = async () => [message("user", "renewal")];

    const result = await createSearchStore(database, history).search(
      actor,
      "renewal",
    );

    expect(result.matches).toHaveLength(0);
  });

  test("a conversation the platform refuses does not hide the others", async () => {
    const actor = await person();
    await conversation(actor, "Broken", "thread-broken", new Date());
    await conversation(
      actor,
      "Fine",
      "thread-fine",
      new Date(Date.now() - 1_000),
    );
    const history: SearchHistory = async ({ threadId }) => {
      if (threadId === "thread-broken") throw new Error("platform said no");
      return [message("assistant", "the renewal is done")];
    };

    const result = await createSearchStore(database, history).search(
      actor,
      "renewal",
    );

    expect(result.read).toBe(1);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]?.channelName).toBe("Fine");
  });

  test("stops at the match ceiling and says it did", async () => {
    const actor = await person();
    await conversation(actor, "Chatty", "thread-chatty", new Date());
    const history: SearchHistory = async () =>
      Array.from({ length: 10 }, () => message("user", "renewal"));

    const result = await createSearchStore(database, history, {
      maxMatches: 3,
    }).search(actor, "renewal");

    expect(result.matches).toHaveLength(3);
    expect(result.truncated).toBe(true);
  });
});

describe("the search route", () => {
  const actor = {
    id: `${prefix}-route-user`,
    email: `${prefix}-route@example.test`,
    name: "Route Person",
  } as AgentActor;

  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", actor);
    await next();
  };

  function appFor(history: SearchHistory) {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/",
      createSearchRoutes(createSearchStore(database, history), requireUser),
    );
    return app;
  }

  test("refuses a query too short to mean anything", async () => {
    const response = await appFor(async () => []).request(
      "http://openbot.test/?q=r",
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Search for at least 2 characters.",
    });
  });

  test("answers under a search key", async () => {
    const response = await appFor(async () => []).request(
      "http://openbot.test/?q=renewal",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      search: {
        query: "renewal",
        matches: [],
        considered: 0,
        read: 0,
        truncated: false,
      },
    });
  });

  test("fails closed without an actor", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/",
      createSearchRoutes(
        createSearchStore(database, async () => []),
        async (_context, next) => {
          await next();
        },
      ),
    );
    const response = await app.request("http://openbot.test/?q=renewal");
    expect(response.status).toBe(401);
  });
});

/*
 * The mount itself.
 *
 * Every test above builds its own Hono app, so all of them would pass while the product answered
 * 404: the route was once registered outside `createApp`, ahead of nothing and behind no guard, and
 * nothing here would have noticed. These read `/api/search` off the app a deployment actually
 * serves.
 */
describe("the app's own mount", () => {
  /*
   * `search` is `createApp`'s last parameter, and these are positional — 38 of them — so the array is
   * padded to its index rather than spelled out. A signature that grows moves the store out of reach
   * and turns the 200 below into a 404, which is this test saying which one moved.
   */
  const SEARCH_PARAMETER = 37;

  function appWithSearch(
    search: SearchStore | undefined,
    environment = testEnvironment(),
  ) {
    const args: unknown[] = Array.from({ length: SEARCH_PARAMETER + 1 });
    args[0] = loadConfig(environment);
    args[SEARCH_PARAMETER] = search;
    return createApp(...(args as Parameters<typeof createApp>));
  }

  /** No identity provider and the switch on: the one administrator, without signing in. */
  function oneAdministrator(overrides: Record<string, string> = {}) {
    const {
      GOOGLE_OAUTH_CLIENT_ID: _id,
      GOOGLE_OAUTH_CLIENT_SECRET: _secret,
      BETTER_AUTH_SECRET: _auth,
      BETTER_AUTH_URL: _url,
      INITIAL_ADMIN_EMAILS: _admins,
      ...rest
    } = testEnvironment();
    return { ...rest, OPENBOT_SINGLE_USER: "true", ...overrides };
  }

  test("serves /api/search to the signed-in person", async () => {
    const app = appWithSearch(
      createSearchStore(database, async () => []),
      oneAdministrator(),
    );
    const response = await app.request(
      "http://openbot.test/api/search?q=renewal",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      search: {
        query: "renewal",
        matches: [],
        considered: 0,
        read: 0,
        truncated: false,
      },
    });
  });

  test("refuses an unauthenticated search rather than searching as nobody", async () => {
    const app = appWithSearch(createSearchStore(database, async () => []));
    const response = await app.request(
      "http://openbot.test/api/search?q=renewal",
    );
    /*
     * 503 rather than 401 because this app was built without the role repository the sign-in guard
     * reads: the deployment cannot say who is asking, so it says that. What matters is that the
     * guard answers and the store never runs — the route is mounted behind it.
     */
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("search");
  });

  test("has no door at all when the deployment built no store", async () => {
    const app = appWithSearch(undefined);
    const response = await app.request(
      "http://openbot.test/api/search?q=renewal",
    );
    expect(response.status).toBe(404);
  });
});
