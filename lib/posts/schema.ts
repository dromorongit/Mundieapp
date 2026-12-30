import { pgTable, uuid, text, timestamp, check, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "../auth/schema";

export const posts = pgTable("posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  content: text("content"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}, (table) => ({
  contentMaxLength: check(
    "posts_content_max_length",
    sql`${table.content} IS NULL OR length(${table.content}) <= 500`,
  ),
  authorCreatedAtIdIdx: index(
    "posts_author_created_at_id_idx",
  ).on(table.authorId, table.createdAt.desc(), table.id.desc()),
}));
