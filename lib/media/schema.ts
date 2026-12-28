import { pgTable, uuid, text, timestamp, integer, unique, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { posts } from "../posts/schema";

export const media = pgTable("media", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("image"),
  key: text("key").notNull(),
  url: text("url"),
  width: integer("width"),
  height: integer("height"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}, (table) => ({
  oneImagePerPost: unique("media_post_id_idx").on(table.postId),
  kindImage: check("media_kind_image", sql`${table.kind} = 'image'`),
}));
