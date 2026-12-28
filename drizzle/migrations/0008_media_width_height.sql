-- Store image dimensions on media rows.

--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "width" integer;

--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "height" integer;
