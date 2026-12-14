CREATE TABLE "site_config" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Table interne : jamais lue par l'API publique de Supabase (voir 0030).
ALTER TABLE "site_config" ENABLE ROW LEVEL SECURITY;
