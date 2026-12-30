CREATE INDEX "profiles_university_id_idx" ON "profiles" USING btree ("university_id");--> statement-breakpoint
CREATE INDEX "posts_author_created_at_id_idx" ON "posts" USING btree ("author_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
