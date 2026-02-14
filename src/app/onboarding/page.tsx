import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { OnboardingStepper } from "@/components/onboarding/OnboardingStepper";

export default async function OnboardingPage() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  // ユーザーレコード取得
  const dbUser = await db.query.users.findFirst({
    where: eq(users.email, user.email!),
  });

  // すでに完了済みならtimelineへ
  if (dbUser?.onboardingCompletedAt) {
    redirect("/timeline");
  }

  return (
    <div className="h-screen overflow-hidden">
      <OnboardingStepper />
    </div>
  );
}
