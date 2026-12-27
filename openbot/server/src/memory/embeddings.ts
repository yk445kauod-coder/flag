import { embeddingsUrl } from "../routing/model";

/** An embedding model, resolved once and used for every vector this process writes or reads. */
export type EmbeddingModel = {
  /** Stored beside every vector. Two models' vectors are not comparable, so recall filters on it. */
  readonly model: string;
  embed(texts: string[]): Promise<number[][]>;
};

/**
 * The deployment's embedding model, or nothing.
 *
 * Nothing is the normal case and a supported one: memory falls back to recency and substring order,
 * exactly as it did before vectors existed. It is what happens on an Anthropic-only deployment,
 * which has no embeddings endpoint, and on any deployment that has not chosen a model.
 *
 * The model id is named rather than guessed. Guessing would write vectors from one model into a
 * table a later deployment reads with another, and the only symptom of that is recall that looks
 * plausible and is wrong — the failure mode that never gets reported as a bug.
 */
export function createEmbeddingModel(options: {
  /** Asks the deployment's credential store every call, so a rotated key is used by the next turn. */
  resolveApiKey: () => Promise<string | null | undefined>;
  model: string;
  url: string;
  fetchImpl?: typeof fetch;
}): EmbeddingModel {
  const call = options.fetchImpl ?? fetch;
  return {
    model: options.model,
    async embed(texts) {
      if (!texts.length) return [];
      const apiKey = await options.resolveApiKey();
      if (!apiKey) throw new Error("No embedding credential is configured.");
      const response = await call(options.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: options.model, input: texts }),
      });
      if (!response.ok)
        throw new Error(
          `Embedding request failed: ${response.status} ${(await response.text()).slice(0, 200)}`,
        );
      const body = (await response.json()) as {
        data?: { embedding?: number[]; index?: number }[];
      };
      const rows = [...(body.data ?? [])].sort(
        (a, b) => (a.index ?? 0) - (b.index ?? 0),
      );
      return rows.map((row) => {
        if (!row.embedding?.length)
          throw new Error("Embedding response carried no vector.");
        return row.embedding;
      });
    },
  };
}

/**
 * The model and endpoint this deployment was configured with, read from the environment.
 *
 * `OPENBOT_EMBEDDING_MODEL` is the whole switch: unset means off. The endpoint defaults to the
 * OpenAI-compatible base the chat model already uses, so a deployment pointed at a local runtime
 * gets local embeddings without a second setting, and one pointed at a vendor gets the vendor's.
 */
export function embeddingSettings(
  environment: Record<string, string | undefined>,
): { model: string; url: string } | undefined {
  const model = environment.OPENBOT_EMBEDDING_MODEL?.trim();
  if (!model) return undefined;
  return { model, url: embeddingsUrl(environment) };
}
