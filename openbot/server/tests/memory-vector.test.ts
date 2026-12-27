import { afterAll, beforeAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createDatabase } from "../src/db/client";
import { agents, users } from "../src/db/schema/core";
import { personalMemories } from "../src/db/schema/memory";
import type { EmbeddingModel } from "../src/memory/embeddings";
import { createMemoryStore } from "../src/memory/store";
import { TEST_POOL, testDatabaseUrl } from "./support/database";

const database = createDatabase(testDatabaseUrl(), TEST_POOL);
const prefix = `memory-vector-${randomUUID()}`;
const owner = `${prefix}-owner`;
const other = `${prefix}-other`;
const bot = `${prefix}-bot`;

/**
 * A stand-in for the provider, defined by what it must do rather than by what it returns: a text
 * lands in the direction of the subject it is about, and one text about running is closer to another
 * than either is to a text about coffee. No network, no key, and the same input always gives the
 * same vector — which is all the store's ranking can be tested on.
 */
const SUBJECTS = [
  ["run", "marathon", "training", "race"],
  ["coffee", "espresso", "beans", "brew"],
  ["invoice", "billing", "payment", "receipt"],
];
function vectorOf(text: string): number[] {
  const words = text.toLocaleLowerCase().split(/\W+/);
  const vector = SUBJECTS.map((subject) =>
    words.some((word) => subject.includes(word)) ? 1 : 0,
  );
  // A constant tail keeps every vector non-zero, so cosine distance stays defined for "no subject".
  return [...vector, 0.01];
}
const embedding: EmbeddingModel = {
  model: "test-embedding",
  async embed(texts) {
    return texts.map(vectorOf);
  },
};

const store = createMemoryStore(database, { embeddings: embedding });
const plainStore = createMemoryStore(database);

beforeAll(async () => {
  await database.insert(users).values([
    { id: owner, email: `${owner}@example.test` },
    { id: other, email: `${other}@example.test` },
  ]);
  await database
    .insert(agents)
    .values({ id: bot, name: "Vector Bot", type: "built_in", configuration: {} });
});

afterAll(async () => {
  await database.delete(users).where(eq(users.id, owner));
  await database.delete(users).where(eq(users.id, other));
  await database.delete(agents).where(eq(agents.id, bot));
});

test("stores the vector and the model that made it", async () => {
  const memory = await store.create(owner, {
    content: "Training for the October marathon",
    provenance: "said by the person",
  });
  const [row] = await database
    .select({
      embedding: personalMemories.embedding,
      model: personalMemories.embeddingModel,
    })
    .from(personalMemories)
    .where(eq(personalMemories.id, memory.id));
  expect(row?.model).toBe("test-embedding");
  expect(row?.embedding?.length).toBe(SUBJECTS.length + 1);
});

test("recall ranks by meaning, not by how recently it was written", async () => {
  const coffee = await store.create(owner, {
    content: "Prefers espresso from the place on the corner",
    provenance: "said by the person",
  });
  // Written last, so a recency-ordered recall puts it first and a semantic one does not.
  const invoices = await store.create(owner, {
    content: "Invoices are due on the fifth",
    provenance: "said by the person",
  });
  const [first] = await store.retrieve(owner, [], "training for a marathon");
  expect(first?.id).toBeDefined();
  expect(first?.content).toContain("marathon");
  expect(first?.id).not.toBe(coffee.id);
  expect(first?.id).not.toBe(invoices.id);
});

test("a memory is not recalled for anyone but its owner", async () => {
  await store.create(other, {
    content: "Training for a different marathon",
    provenance: "said by the person",
  });
  const recalled = await store.retrieve(owner, [], "marathon training");
  expect(recalled.length).toBeGreaterThan(0);
  expect(
    recalled.every((memory) => memory.ownerUserId === owner),
  ).toBe(true);
});

test("a memory written before the model was configured gets a vector on the next pass", async () => {
  const legacy = await plainStore.create(owner, {
    content: "Brews coffee at four in the afternoon",
    provenance: "said by the person",
  });
  const [before] = await database
    .select({ embedding: personalMemories.embedding })
    .from(personalMemories)
    .where(eq(personalMemories.id, legacy.id));
  expect(before?.embedding).toBeNull();

  const written = await store.embedPending();
  expect(written).toBeGreaterThan(0);

  const [after] = await database
    .select({
      embedding: personalMemories.embedding,
      model: personalMemories.embeddingModel,
    })
    .from(personalMemories)
    .where(eq(personalMemories.id, legacy.id));
  expect(after?.model).toBe("test-embedding");
  expect(after?.embedding?.length).toBe(SUBJECTS.length + 1);
});

test("without a model, nothing changes: the rows are still recalled by substring", async () => {
  const recalled = await plainStore.retrieve(owner, [], "marathon");
  expect(recalled.length).toBeGreaterThan(0);
  expect(recalled.every((memory) => memory.content.includes("marathon"))).toBe(
    true,
  );
});

test("a failed embedding does not lose the memory", async () => {
  const failing = createMemoryStore(database, {
    embeddings: {
      model: "test-embedding",
      async embed() {
        throw new Error("provider is down");
      },
    },
  });
  const memory = await failing.create(owner, {
    content: "Has a passport that expires in 2031",
    provenance: "said by the person",
  });
  const [row] = await database
    .select({ embedding: personalMemories.embedding })
    .from(personalMemories)
    .where(eq(personalMemories.id, memory.id));
  expect(row?.embedding).toBeNull();
  // Recall degrades to what it did before vectors — substring and recency — rather than to nothing.
  expect(
    (await failing.retrieve(owner, [], "passport")).map(
      (recalled) => recalled.id,
    ),
  ).toContain(memory.id);
  expect((await failing.list(owner)).map((listed) => listed.id)).toContain(
    memory.id,
  );
});
