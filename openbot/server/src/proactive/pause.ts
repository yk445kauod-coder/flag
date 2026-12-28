/**
 * Background work, switched off by the person it belongs to.
 *
 * One switch covers everything that runs without a message: check-ins, routines, and the morning
 * brief. A paused person still chats, still gets answers, and keeps every task and conversation they
 * had; what stops is new work starting on its own.
 *
 * Read at each dispatch point rather than latched anywhere. A pause written between a sweep's read
 * and its run costs at most that one run, and the next pass sees it.
 */
import { eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { backgroundWorkPause } from "../db/schema/lifecycle";

export function createBackgroundWorkStore(database: Database) {
  return {
    /** Whether this person has paused background work. No row is the ordinary, running state. */
    async paused(ownerUserId: string): Promise<boolean> {
      const [row] = await database
        .select({ ownerUserId: backgroundWorkPause.ownerUserId })
        .from(backgroundWorkPause)
        .where(eq(backgroundWorkPause.ownerUserId, ownerUserId))
        .limit(1);
      return Boolean(row);
    },

    /**
     * Pause or resume, and answer the state that now holds. Idempotent in both directions: two tabs
     * pressing the same switch write the same row, and resuming a person who was not paused does not
     * fail.
     */
    async set(ownerUserId: string, paused: boolean): Promise<boolean> {
      if (paused) {
        await database
          .insert(backgroundWorkPause)
          .values({ ownerUserId })
          .onConflictDoNothing();
      } else {
        await database
          .delete(backgroundWorkPause)
          .where(eq(backgroundWorkPause.ownerUserId, ownerUserId));
      }
      return paused;
    },
  };
}

export type BackgroundWorkStore = ReturnType<typeof createBackgroundWorkStore>;
