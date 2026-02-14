import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { BottomNav } from "@/components/layout/BottomNav";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  // ユーザーレコード確認
  const dbUser = await db.query.users.findFirst({
    where: eq(users.email, user.email!),
  });

  // オンボーディング未完了ならリダイレクト
  if (!dbUser?.onboardingCompletedAt) {
    redirect("/onboarding");
  }

  return (
    <div className="h-screen flex flex-col bg-deep-black">
      <main className="flex-1 overflow-y-auto pb-16">{children}</main>
      <BottomNav />
    </div>
  );
}
