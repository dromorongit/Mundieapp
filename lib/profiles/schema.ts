import { pgTable, uuid, text, timestamp, check, unique, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "../auth/schema";
import { universities } from "../universities/schema";

export const profiles = pgTable("profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  username: text("username").notNull(),
  bio: text("bio"),
  universityId: uuid("university_id").references(() => universities.id, {
    onDelete: "set null",
  }),
  avatarKey: text("avatar_key"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}, (table) => ({
  userIdUnique: unique("profiles_user_id_idx").on(table.userId),
  usernameUnique: unique("profiles_username_idx").on(table.username),
  usernameFormat: check(
    "profiles_username_format",
    sql`${table.username} ~ '^[a-zA-Z0-9_]{3,20}$'`,
  ),
  usernameLowercase: check(
    "profiles_username_lowercase",
    sql`${table.username} = lower(${table.username})`,
  ),
  usernameNotReserved: check(
    "profiles_username_not_reserved",
    sql`lower(${table.username}) NOT IN ('admin','administrator','root','support','me','api','www','info','contact','help','login','logout','signup','signin','register','profile','settings','feed','notifications','search','explore','trending','verify','reset-password','change-password','health','moderator','stats','null','undefined','true','false')`,
  ),
  bioMaxLength: check(
    "profiles_bio_max_length",
    sql`${table.bio} IS NULL OR length(${table.bio}) <= 160`,
  ),
  universityIdIdx: index("profiles_university_id_idx").on(table.universityId),
}));
