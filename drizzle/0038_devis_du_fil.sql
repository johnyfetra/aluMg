ALTER TABLE "post_offers" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "post_offers" CASCADE;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "post_id" uuid;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quotes_post_idx" ON "quotes" USING btree ("post_id");--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "chosen_offer_id";