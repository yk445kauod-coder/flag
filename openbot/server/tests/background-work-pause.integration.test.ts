import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { frameMorningBrief } from "@openbot/shared/morning-brief";
import { eq, like } from "drizzle-orm";
import { Hono } from "hono";
import { createAgentProfileStore } from "../src/agents/profile-store";
import type { AgentActor } from "../src/agents/profile-types";
import type { AppVariables } from "../src/auth/guards";
import { MORNING_BRIEF_KIND } from "../src/channels/morning-brief";
import { createChannelStore } from "../src/channels/routes";
import { createThreadIdentity } from "../src/channels/thread-identity";
import { createDatabase } from "../src/db/client";
import {
  agentProfiles,
  agents,
  channels,
  intelligenceChannelMappings,
  routineRuns,
  routines,
  users,
  workItems,
} from "../src/db/schema";
import { backgroundWorkPause } from "../src/db/schema/lifecycle";
import { proactiveSettings } from "../src/db/schema/proactive";
import type { ProactiveEngine } from "../src/proactive/engine";
import { createProactiveRoutes } from "../src/proactive/routes";
import { createProactiveStore } from "../src/proactive/store";
import { createRoutineStore } from "../src/routines/store";
import { TEST_POOL, testDatabaseUrl } from "./support/database";

const database = createDatabase(testDatabaseUrl(), TEST_POOL);
const profileStore = createAgentProfileStore(
  database,
  new URL("https://managed.example.test/ag-ui"),
);
const store = createChannelStore(
  database,
  profileStore,
  createThreadIdentity("test-deployment"),
);
const proactive = createProactiveStore(database);
const routineStore = createRoutineStore(database);

const prefix = `background-pause-${randomUUID()}`;
const userIds: string[] = [];
const agentIds: string[] = [];
const channelIds: string[] = [];
const routineIds: string[] = [];

afterEach(async () => {
  for (const routineId of routineIds.splice(0)) {
    await database
      .delete(routineRuns)
      .where(eq(routineRuns.routineId, routineId));
    await database.delete(routines).where(eq(routines.id, routineId));
  }
  for (const channelId of channelIds.splice(0)) {
    await database
      .delete(intelligenceChannelMappings)
      .where(eq(intelligenceChannelMappings.channelId, channelId));
    await database
      .delete(workItems)
      .where(like(workItems.key, `${channelId}%`));
    await database.delete(channels).where(eq(channels.id, channelId));
  }
  for (const agentId of agentIds.splice(0)) {
    await database
      .delete(proactiveSettings)
      .where(eq(proactiveSettings.agentId, agentId));
    await database
      .delete(agentProfiles)
      .where(eq(agentProfiles.agentId, agentId));
    await database.delete(agents).where(eq(agents.id, agentId));
  }
  for (const userId of userIds.splice(0))
    await database.delete(users).where(eq(users.id, userId));
});

afterAll(async () => {
  await database.$client.close();
});

async function createUser(): Promise<AgentActor> {
  const id = `${prefix}-user-${randomUUID()}`;
  await database.insert(users).values({ id, email: `${id}@example.test` });
  userIds.push(id);
  return { id, role: "user" };
}

async function createBot(owner: AgentActor): Promise<string> {
  const profile = await profileStore.create(owner, {
    name: "Operations Bot",
    title: "Operations",
    roleDescription: "Keep the day moving.",
    visibility: "private",
  });
  agentIds.push(profile.id);
  return profile.id;
}

/** The person's conversation with the Bot, with something already said in it. */
async function usedChat(owner: AgentActor, bot: string) {
  const chat = await store.direct(owner, bot);
  channelIds.push(chat.id);
  await store.recordActivity(owner, chat.id, {
    text: "What's on today?",
    agentId: null,
    at: new Date(),
  });
  return chat;
}

async function dueCheckIn(owner: AgentActor, bot: string, channelId: string) {
  const id = `${prefix}-setting-${randomUUID()}`;
  await database.insert(proactiveSettings).values({
    id,
    ownerUserId: owner.id,
    agentId: bot,
    channelId,
    threadId: `${prefix}-thread-${randomUUID()}`,
    nextRunAt: new Date(Date.now() - 60_000),
  });
  return id;
}

async function dueRoutine(owner: AgentActor, bot: string, channelId: string) {
  const id = `${prefix}-routine-${randomUUID()}`;
  await database.insert(routines).values({
    id,
    ownerUserId: owner.id,
    agentId: bot,
    channelId,
    instruction: "Post the standup digest.",
    cron: "0 9 * * *",
    nextRunAt: new Date(Date.now() - 60_000),
  });
  routineIds.push(id);
  return id;
}

async function checkInClock(id: string) {
  const [row] = await database
    .select({ nextRunAt: proactiveSettings.nextRunAt })
    .from(proactiveSettings)
    .where(eq(proactiveSettings.id, id));
  return row?.nextRunAt;
}

describe("background work, switched off by the person", () => {
  test("pauses and resumes, and both directions are idempotent", async () => {
    const owner = await createUser();

    expect(await proactive.paused(owner.id)).toBe(false);
    expect(await proactive.setPaused(owner.id, true)).toBe(true);
    expect(await proactive.paused(owner.id)).toBe(true);
    // Pressing the same switch twice writes the same row rather than failing on the primary key.
    expect(await proactive.setPaused(owner.id, true)).toBe(true);
    expect(await proactive.paused(owner.id)).toBe(true);

    expect(await proactive.setPaused(owner.id, false)).toBe(false);
    expect(await proactive.paused(owner.id)).toBe(false);
    // Resuming somebody who was not paused is not an error.
    expect(await proactive.setPaused(owner.id, false)).toBe(false);

    const rows = await database
      .select({ owner: backgroundWorkPause.ownerUserId })
      .from(backgroundWorkPause)
      .where(eq(backgroundWorkPause.ownerUserId, owner.id));
    expect(rows).toEqual([]);
  });

  test("holds a due check-in, and starts it once the person resumes", async () => {
    const owner = await createUser();
    const other = await createUser();
    const bot = await createBot(owner);
    const chat = await usedChat(owner, bot);
    const held = await dueCheckIn(owner, bot, chat.id);
    const runs = await dueCheckIn(other, bot, chat.id);

    await proactive.setPaused(owner.id, true);
    const whilePaused = await proactive.claimDue(10);
    expect(whilePaused.map((setting) => setting.id)).not.toContain(held);
    // Somebody else's check-in is none of this person's business, and still runs.
    expect(whilePaused.map((setting) => setting.id)).toContain(runs);

    await proactive.setPaused(owner.id, false);
    const afterResume = await proactive.claimDue(10);
    expect(afterResume.map((setting) => setting.id)).toContain(held);
    // Claiming moves the clock a full interval ahead, and never while the person was paused.
    expect((await checkInClock(held))?.valueOf()).toBeGreaterThan(Date.now());
  });

  test("holds a due routine, and fires it once the person resumes", async () => {
    const owner = await createUser();
    const bot = await createBot(owner);
    const chat = await usedChat(owner, bot);
    const routineId = await dueRoutine(owner, bot, chat.id);

    await proactive.setPaused(owner.id, true);
    const whilePaused = await routineStore.dueRoutines(50);
    expect(whilePaused.map((routine) => routine.id)).not.toContain(routineId);

    await proactive.setPaused(owner.id, false);
    const afterResume = await routineStore.dueRoutines(50);
    expect(afterResume.map((routine) => routine.id)).toContain(routineId);
    // The clock was never moved while paused, so the routine is due, not silently skipped.
    expect(
      afterResume
        .find((routine) => routine.id === routineId)
        ?.nextRunAt.valueOf(),
    ).toBeLessThan(Date.now());
  });

  test("takes no morning brief while paused, and serves the day once resumed", async () => {
    const owner = await createUser();
    const bot = await createBot(owner);
    const chat = await usedChat(owner, bot);
    const brief = frameMorningBrief("Give me my morning brief.");
    await proactive.setPaused(owner.id, true);

    const paused = await store.morningBrief(owner, bot, "2026-10-26", brief);
    // `paused` is what tells Chat its local day-hold was not spent, so it asks again later.
    expect(paused).toMatchObject({
      claimed: false,
      paused: true,
      channel: { id: chat.id },
    });
    const queued = await database
      .select({ key: workItems.key })
      .from(workItems)
      .where(eq(workItems.kind, MORNING_BRIEF_KIND));
    expect(queued.filter((item) => item.key.startsWith(`${chat.id}:`))).toEqual(
      [],
    );

    // The date was not claimed, so resuming the same day still serves that day's brief.
    await proactive.setPaused(owner.id, false);
    const resumed = await store.morningBrief(owner, bot, "2026-10-26", brief);
    expect(resumed.claimed).toBe(true);
    // The key is absent, not false: a resumed brief is an ordinary one, with nothing to hold back.
    expect(Object.hasOwn(resumed, "paused")).toBe(false);
  });

  test("answers the switch for this person alone, and refuses a body that is not a boolean", async () => {
    const owner = await createUser();
    const other = await createUser();
    const appFor = (actor: AgentActor) => {
      const app = new Hono<{ Variables: AppVariables }>();
      app.route(
        "/api/proactive",
        createProactiveRoutes(
          proactive,
          {} as ProactiveEngine,
          async (c, next) => {
            c.set("actor", actor as AppVariables["actor"]);
            await next();
          },
        ),
      );
      return app;
    };
    const pausedOf = async (response: Response) =>
      ((await response.json()) as { background: { paused: boolean } })
        .background.paused;
    const own = appFor(owner);

    expect(await pausedOf(await own.request("/api/proactive/background"))).toBe(
      false,
    );
    const paused = await own.request("/api/proactive/background", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paused: true }),
    });
    expect(paused.status).toBe(200);
    expect(await pausedOf(paused)).toBe(true);
    // The switch is one person's: somebody else is still running in the background.
    expect(
      await pausedOf(await appFor(other).request("/api/proactive/background")),
    ).toBe(false);

    const refused = await own.request("/api/proactive/background", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paused: "yes" }),
    });
    expect(refused.status).toBe(400);
    expect(await proactive.paused(owner.id)).toBe(true);
    await proactive.setPaused(owner.id, false);
  });
});
