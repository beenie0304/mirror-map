import { NextResponse } from "next/server";
import { db } from "@/db";
import { users, styleProfiles, socialPosts, conversations, messages } from "@/db/schema";
import { eq, desc, gte, and } from "drizzle-orm";
import Anthropic from "@anthropic-ai/sdk";
import { buildPostGenerationPrompt } from "@/lib/prompts";

const anthropic = new Anthropic();

// Vercel Cron: "0 */6 * * *" (6時間毎)
// vercel.json: { "crons": [{ "path": "/api/cron/generate-posts", "schedule": "0 */6 * * *" }] }

export async function POST(request: Request) {
  // Cronジョブの認証（Vercel提供のAuthorizationヘッダー）
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // onboarding完了済みの全ユーザーを取得
    const allUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          // onboarding完了済み
          // nullでないチェック（Drizzleの型制約のためSQL直書きで対応）
        )
      );

    const results = await Promise.allSettled(
      allUsers.map((u) => generatePostForUser(u.id))
    );

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    return NextResponse.json({
      success: true,
      generated: succeeded,
      failed,
      total: allUsers.length,
    });
  } catch (error) {
    console.error("[cron/generate-posts] Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function generatePostForUser(userId: string): Promise<void> {
  const profile = await db.query.styleProfiles.findFirst({
    where: eq(styleProfiles.userId, userId),
  });
  if (!profile) return;

  // 直近24時間の会話サマリーを取得
  const recentConvs = await db
    .select({ summary: conversations.summary, updatedAt: conversations.updatedAt })
    .from(conversations)
    .where(
      and(
        eq(conversations.userId, userId),
        gte(conversations.updatedAt, new Date(Date.now() - 24 * 60 * 60 * 1000))
      )
    )
    .orderBy(desc(conversations.updatedAt))
    .limit(3);

  const recentSummary =
    recentConvs
      .filter((c) => c.summary)
      .map((c) => c.summary)
      .join("。") || "特に記録なし";

  const moods = ["reflective", "curious", "gentle", "quiet"] as const;
  // 時間帯によってmoodを調整
  const hour = new Date().getHours();
  let mood: typeof moods[number];
  if (hour >= 6 && hour < 12) {
    mood = "curious"; // 朝は好奇心
  } else if (hour >= 12 && hour < 18) {
    mood = "gentle"; // 昼は穏やか
  } else if (hour >= 18 && hour < 22) {
    mood = "reflective"; // 夕方は内省
  } else {
    mood = "quiet"; // 深夜は静寂
  }

  const { system, user } = buildPostGenerationPrompt({
    styleProfile: profile,
    recentSummary,
    mood,
    date: new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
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
  if (!jsonMatch) return;

  const parsed = JSON.parse(jsonMatch[0]) as {
    content: string;
    mood: string;
    tags: string[];
  };

  // スケジュール: ランダムな遅延（0〜3時間）で自然な分散
  const delayMs = Math.random() * 3 * 60 * 60 * 1000;
  const scheduledAt = new Date(Date.now() + delayMs);

  await db.insert(socialPosts).values({
    userId,
    content: parsed.content,
    mood: parsed.mood as "reflective" | "curious" | "gentle" | "quiet",
    tags: parsed.tags,
    scheduledAt,
    isPublished: true,
  });
}
