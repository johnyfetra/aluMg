CREATE TABLE "import_examples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"text" text NOT NULL,
	"items" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_examples" ADD CONSTRAINT "import_examples_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_examples_user_idx" ON "import_examples" USING btree ("user_id","created_at");--> statement-breakpoint
-- comme toutes les tables : fermée à l'API publique de Supabase (accès par le serveur seulement)
ALTER TABLE "import_examples" ENABLE ROW LEVEL SECURITY;