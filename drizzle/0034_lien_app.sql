CREATE TABLE "app_handoffs" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_handoffs" ADD CONSTRAINT "app_handoffs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Table interne : jamais lue par l'API publique de Supabase (voir 0030).
ALTER TABLE "app_handoffs" ENABLE ROW LEVEL SECURITY;
