-- Not generated, and must survive a regeneration: migration 0010 dropped the extension when the
-- old document index went with it, so a deployment that has walked the chain no longer has it.
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
ALTER TABLE "personal_memories" ADD COLUMN "embedding" vector;--> statement-breakpoint
ALTER TABLE "personal_memories" ADD COLUMN "embedding_model" text;--> statement-breakpoint
CREATE INDEX "personal_memories_embedding_idx" ON "personal_memories" USING btree ("owner_user_id","embedding_model");