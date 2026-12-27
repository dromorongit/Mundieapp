import { pgTable, uuid, timestamp, unique, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "../auth/schema";

export const follows = pgTable("follows", {
  id: uuid("id").defaultRandom().primaryKey(),
  followerId: uuid("follower_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  followingId: uuid("following_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}, (table) => ({
  followerFollowingUnique: unique(
    "follows_follower_following_unique",
  ).on(table.followerId, table.followingId),
  noSelfFollow: check(
    "follows_no_self_follow",
    sql`${table.followerId} <> ${table.followingId}`,
  ),
}));
