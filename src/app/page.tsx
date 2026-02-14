import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export default async function Home() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  // ユーザーレコード取得・作成
  let dbUser = await db.query.users.findFirst({
    where: eq(users.email, user.email!),
  });

  if (!dbUser) {
    // 初回ログイン時：users作成
    const [created] = await db
      .insert(users)
      .values({ email: user.email! })
      .returning();
    dbUser = created;
  }

  // オンボーディング完了チェック
  if (!dbUser.onboardingCompletedAt) {
    redirect("/onboarding");
  }

  // 完了済み → timeline
  redirect("/timeline");
}
