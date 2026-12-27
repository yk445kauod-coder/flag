import { customType } from "drizzle-orm/pg-core";

/**
 * A `pgvector` column that does not declare its width.
 *
 * Drizzle's own `vector()` wants the dimensions when the table is defined, which would tie the
 * column to one embedding model for the life of the database: 1536 for OpenAI's small model, 768
 * for `nomic-embed-text`, 1024 for the large ones. This keeps the width out of the schema, and each
 * row records the model that produced its vector in `embedding_model`, so a query only ever compares
 * vectors that came from the same model — which is the only comparison that means anything.
 *
 * The cost is that pgvector cannot build an index on a column with no width, so recall is a
 * sequential scan. That is the honest trade for a table whose shape is not known until a model is
 * chosen; a person's memories are thousands of rows, not millions, and picking the model is worth
 * more than the index.
 */
export const vectorColumn = customType<{
  data: number[];
  driverData: string;
}>({
  dataType: () => "vector",
  // pgvector's text form, which is also what comes back out: "[0.1,-0.2,...]".
  toDriver: (value) => `[${value.join(",")}]`,
  fromDriver: (value) => JSON.parse(value) as number[],
});
