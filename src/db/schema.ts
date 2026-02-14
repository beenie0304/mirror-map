import {
  pgTable,
  uuid,
  text,
  boolean,
  smallint,
  real,
  integer,
  timestamp,
  jsonb,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ─── Enums ───────────────────────────────────────────────────────────────────

export const memorySensitivityEnum = pgEnum("memory_sensitivity", [
  "normal",
  "sensitive",
  "restricted",
]);

export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);

export const entryTypeEnum = pgEnum("entry_type", ["chat", "diary"]);

export const postMoodEnum = pgEnum("post_mood", [
  "reflective",
  "curious",
  "gentle",
  "quiet",
]);

// ─── Tables ──────────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").unique().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {
    withTimezone: true,
  }),
  lastResetAt: timestamp("last_reset_at", { withTimezone: true }),
});

export const styleProfiles = pgTable("style_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // オンボーディング回答 (JSONB)
  answers: jsonb("answers").notNull().default({}),
  // 話し方サンプル（ユーザーが書いた実文章）
  speechSamples: text("speech_samples").array().notNull().default([]),
  // AIが生成した人格サマリー
  personaSummary: text("persona_summary").notNull().default(""),
  // 生成されたsystem promptスニペット
  systemSnippet: text("system_snippet").notNull().default(""),
  // 感情トーン設定
  warmthLevel: smallint("warmth_level").notNull().default(3),
  // 短文応答の割合 (0.0〜1.0)
  silenceRatio: real("silence_ratio").notNull().default(0.15),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const memoryItems = pgTable(
  "memory_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    summary: text("summary").notNull(),
    sensitivity: memorySensitivityEnum("sensitivity")
      .notNull()
      .default("normal"),
    tags: text("tags").array().default([]),
    sourceConvId: uuid("source_conv_id"),
    recalledCount: integer("recalled_count").default(0),
    lastRecalledAt: timestamp("last_recalled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    userIdIdx: index("memory_items_user_id_idx").on(table.userId),
  })
);

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title"),
  entryType: entryTypeEnum("entry_type").notNull().default("chat"),
  summary: text("summary"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    // { is_silent: bool, memory_refs: uuid[] }
    meta: jsonb("meta").default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    convIdIdx: index("messages_conv_id_idx").on(table.conversationId),
  })
);

export const socialPosts = pgTable(
  "social_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    mood: postMoodEnum("mood"),
    tags: text("tags").array().default([]),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    isPublished: boolean("is_published").default(false),
  },
  (table) => ({
    userPublishedIdx: index("social_posts_user_published_idx").on(
      table.userId,
      table.isPublished
    ),
  })
);

export const resetEvents = pgTable("reset_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason"),
  // 削除前の統計情報のみ（内容なし）
  dataSnapshot: jsonb("data_snapshot"),
  executedAt: timestamp("executed_at", { withTimezone: true }).defaultNow(),
});

// ─── Types ───────────────────────────────────────────────────────────────────

export type User = typeof users.$inferSelect;
export type StyleProfile = typeof styleProfiles.$inferSelect;
export type MemoryItem = typeof memoryItems.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type SocialPost = typeof socialPosts.$inferSelect;
export type ResetEvent = typeof resetEvents.$inferSelect;
