import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { db } from "@/db";
import {
  conversations,
  messages,
  styleProfiles,
  memoryItems,
  socialPosts,
  resetEvents,
  users,
} from "@/db/schema";
import { eq, and, desc, lt } from "drizzle-orm";
import Anthropic from "@anthropic-ai/sdk";
import {
  buildChatSystemPrompt,
  buildPersonaGenerationPrompt,
  buildMemoryExtractionPrompt,
  buildPostGenerationPrompt,
  ONBOARDING_QUESTIONS,
} from "@/lib/prompts";

const anthropic = new Anthropic();

// ─── Onboarding Router ───────────────────────────────────────────────────────

export const onboardingRouter = createTRPCRouter({
  getQuestions: protectedProcedure.query(() => {
    return ONBOARDING_QUESTIONS;
  }),

  generatePersona: protectedProcedure
    .input(
      z.object({
        answers: z.record(z.string()),
        speechSamples: z.array(z.string()).min(1),
      })
    )
    .mutation(async ({ input }) => {
      const { system, user } = buildPersonaGenerationPrompt(
        input.answers,
        input.speechSamples
      );

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-5-20250929",
        max_tokens: 1024,
        messages: [{ role: "user", content: user }],
        system,
      });

      const text =
        response.content[0].type === "text" ? response.content[0].text : "";

      // JSON抽出（マークダウン等を除去）
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "ペルソナ生成に失敗しました",
        });
      }

      return JSON.parse(jsonMatch[0]) as {
        persona_summary: string;
        system_snippet: string;
        warmth_level: number;
        silence_ratio: number;
        dominant_tones: string[];
        silence_triggers: string[];
      };
    }),

  saveProfile: protectedProcedure
    .input(
      z.object({
        answers: z.record(z.string()),
        speechSamples: z.array(z.string()).min(1),
        personaSummary: z.string(),
        systemSnippet: z.string(),
        warmthLevel: z.number().int().min(1).max(5),
        silenceRatio: z.number().min(0).max(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;

      // style_profile upsert
      await db
        .insert(styleProfiles)
        .values({
          userId,
          answers: input.answers,
          speechSamples: input.speechSamples,
          personaSummary: input.personaSummary,
          systemSnippet: input.systemSnippet,
          warmthLevel: input.warmthLevel,
          silenceRatio: input.silenceRatio,
        })
        .onConflictDoUpdate({
          target: styleProfiles.userId,
          set: {
            answers: input.answers,
            speechSamples: input.speechSamples,
            personaSummary: input.personaSummary,
            systemSnippet: input.systemSnippet,
            warmthLevel: input.warmthLevel,
            silenceRatio: input.silenceRatio,
            updatedAt: new Date(),
          },
        });

      // onboarding完了マーク
      await db
        .update(users)
        .set({ onboardingCompletedAt: new Date() })
        .where(eq(users.id, userId));

      return { success: true };
    }),
});

// ─── Chat Router ─────────────────────────────────────────────────────────────

export const chatRouter = createTRPCRouter({
  getConversations: protectedProcedure
    .input(
      z.object({
        entryType: z.enum(["chat", "diary"]).optional(),
        limit: z.number().int().min(1).max(50).default(20),
        cursor: z.string().uuid().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const conditions = [eq(conversations.userId, userId)];
      if (input.entryType) {
        conditions.push(eq(conversations.entryType, input.entryType));
      }

      const results = await db
        .select()
        .from(conversations)
        .where(and(...conditions))
        .orderBy(desc(conversations.updatedAt))
        .limit(input.limit);

      return results;
    }),

  getMessages: protectedProcedure
    .input(z.object({ conversationId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      // 権限チェック
      const conv = await db.query.conversations.findFirst({
        where: and(
          eq(conversations.id, input.conversationId),
          eq(conversations.userId, ctx.user.id)
        ),
      });
      if (!conv) throw new TRPCError({ code: "NOT_FOUND" });

      return db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, input.conversationId))
        .orderBy(messages.createdAt);
    }),

  newConversation: protectedProcedure
    .input(
      z.object({
        entryType: z.enum(["chat", "diary"]).default("chat"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [conv] = await db
        .insert(conversations)
        .values({
          userId: ctx.user.id,
          entryType: input.entryType,
        })
        .returning();
      return conv;
    }),

  sendMessage: protectedProcedure
    .input(
      z.object({
        conversationId: z.string().uuid(),
        content: z.string().min(1).max(4000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;

      // 1. 権限チェック + 会話取得
      const conv = await db.query.conversations.findFirst({
        where: and(
          eq(conversations.id, input.conversationId),
          eq(conversations.userId, userId)
        ),
      });
      if (!conv) throw new TRPCError({ code: "NOT_FOUND" });

      // 2. style_profile取得
      const profile = await db.query.styleProfiles.findFirst({
        where: eq(styleProfiles.userId, userId),
      });
      if (!profile)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "プロファイルが未設定です",
        });

      // 3. 記憶取得（restrictedを除外）
      const memories = await db
        .select()
        .from(memoryItems)
        .where(
          and(
            eq(memoryItems.userId, userId),
            // restricted は除外（型安全のためsqlを使用）
          )
        )
        .orderBy(desc(memoryItems.createdAt))
        .limit(15);
      const filteredMemories = memories.filter(
        (m) => m.sensitivity !== "restricted"
      );

      // 4. 過去メッセージ取得（直近10往復）
      const pastMessages = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, input.conversationId))
        .orderBy(desc(messages.createdAt))
        .limit(20);
      const orderedMessages = pastMessages.reverse();

      // 5. ユーザーメッセージ保存
      await db.insert(messages).values({
        conversationId: input.conversationId,
        role: "user",
        content: input.content,
      });

      // 6. システムプロンプト構築
      const systemPrompt = buildChatSystemPrompt({
        styleProfile: profile,
        memories: filteredMemories,
        entryType: conv.entryType,
      });

      // 7. silence判定（確率的）
      const isSilent = Math.random() < profile.silenceRatio;

      // 8. Claude API呼び出し
      const anthropicMessages = [
        ...orderedMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user" as const, content: input.content },
      ];

      if (isSilent) {
        anthropicMessages.push({
          role: "user" as const,
          content:
            "[内部指示: 今回は静寂モード。1〜2文の短い応答のみ。余白を大切に。]",
        });
      }

      const aiResponse = await anthropic.messages.create({
        model: "claude-sonnet-4-5-20250929",
        max_tokens: isSilent ? 200 : 600,
        system: systemPrompt,
        messages: anthropicMessages,
      });

      const aiContent =
        aiResponse.content[0].type === "text"
          ? aiResponse.content[0].text
          : "";

      // 9. AI応答保存
      const [savedMessage] = await db
        .insert(messages)
        .values({
          conversationId: input.conversationId,
          role: "assistant",
          content: aiContent,
          meta: { is_silent: isSilent },
        })
        .returning();

      // 10. 会話updatedAt更新
      await db
        .update(conversations)
        .set({ updatedAt: new Date() })
        .where(eq(conversations.id, input.conversationId));

      // 11. 記憶抽出（非同期・バックグラウンド、8往復毎）
      if (orderedMessages.length > 0 && orderedMessages.length % 8 === 0) {
        extractAndSaveMemories(
          userId,
          input.conversationId,
          orderedMessages.map((m) => `${m.role}: ${m.content}`).join("\n")
        ).catch(console.error);
      }

      return { message: savedMessage };
    }),
});

// ─── Memory Extraction (Background) ─────────────────────────────────────────

async function extractAndSaveMemories(
  userId: string,
  conversationId: string,
  conversationText: string
) {
  const { system, user } = buildMemoryExtractionPrompt(conversationText);

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001", // 軽量タスク
    max_tokens: 1024,
    system,
    messages: [{ role: "user", content: user }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "[]";
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return;

  const extracted = JSON.parse(jsonMatch[0]) as Array<{
    content: string;
    summary: string;
    sensitivity: "normal" | "sensitive" | "restricted";
    tags: string[];
  }>;

  if (extracted.length === 0) return;

  await db.insert(memoryItems).values(
    extracted.map((item) => ({
      userId,
      content: item.content,
      summary: item.summary,
      sensitivity: item.sensitivity,
      tags: item.tags,
      sourceConvId: conversationId,
    }))
  );
}

// ─── Social Router ────────────────────────────────────────────────────────────

export const socialRouter = createTRPCRouter({
  getFeed: protectedProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(50).default(20),
        before: z.string().datetime().optional(),
      })
    )
    .query(async ({ input }) => {
      const conditions = [eq(socialPosts.isPublished, true)];
      if (input.before) {
        conditions.push(lt(socialPosts.scheduledAt, new Date(input.before)));
      }

      return db
        .select()
        .from(socialPosts)
        .where(and(...conditions))
        .orderBy(desc(socialPosts.scheduledAt))
        .limit(input.limit);
    }),

  generatePost: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.user.id;

    const profile = await db.query.styleProfiles.findFirst({
      where: eq(styleProfiles.userId, userId),
    });
    if (!profile) throw new TRPCError({ code: "BAD_REQUEST" });

    const moods = ["reflective", "curious", "gentle", "quiet"] as const;
    const mood = moods[Math.floor(Math.random() * moods.length)];

    const { system, user } = buildPostGenerationPrompt({
      styleProfile: profile,
      recentSummary: "特に記録なし",
      mood,
      date: new Date().toISOString(),
    });

    const response = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      system,
      messages: [{ role: "user", content: user }],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

    const parsed = JSON.parse(jsonMatch[0]) as {
      content: string;
      mood: string;
      tags: string[];
    };

    const [post] = await db
      .insert(socialPosts)
      .values({
        userId,
        content: parsed.content,
        mood: parsed.mood as "reflective" | "curious" | "gentle" | "quiet",
        tags: parsed.tags,
        scheduledAt: new Date(),
        isPublished: true,
      })
      .returning();

    return post;
  }),
});

// ─── Settings Router ──────────────────────────────────────────────────────────

export const settingsRouter = createTRPCRouter({
  resetAll: protectedProcedure
    .input(
      z.object({
        confirmationCode: z.string(), // UI側で生成した確認コード
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;

      // 確認コードチェック（UI側で "DELETE-MY-DATA" 等を要求）
      if (input.confirmationCode !== "DELETE-MY-DATA") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "確認コードが正しくありません",
        });
      }

      // 削除前の統計情報のみ記録
      const [memCount] = await db
        .select()
        .from(memoryItems)
        .where(eq(memoryItems.userId, userId));
      const [convCount] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.userId, userId));

      // リセットイベント記録（統計のみ、内容なし）
      await db.insert(resetEvents).values({
        userId,
        reason: input.reason,
        dataSnapshot: {
          memory_count: memCount ? 1 : 0,
          conversation_count: convCount ? 1 : 0,
          reset_at: new Date().toISOString(),
        },
      });

      // 全データ削除（CASCADE で関連データも削除される）
      await db.delete(memoryItems).where(eq(memoryItems.userId, userId));
      await db.delete(conversations).where(eq(conversations.userId, userId));
      await db.delete(styleProfiles).where(eq(styleProfiles.userId, userId));
      await db.delete(socialPosts).where(eq(socialPosts.userId, userId));

      // onboarding未完了状態に戻す
      await db
        .update(users)
        .set({ onboardingCompletedAt: null, lastResetAt: new Date() })
        .where(eq(users.id, userId));

      return { success: true };
    }),
});
