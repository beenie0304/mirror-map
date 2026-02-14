import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { getUser } from "@/lib/supabase/server";
import { db } from "@/db";
import type { User } from "@supabase/supabase-js";

interface CreateContextOptions {
  user: User | null;
}

export async function createContext(): Promise<CreateContextOptions> {
  const user = await getUser();
  return { user };
}

const t = initTRPC.context<CreateContextOptions>().create({
  transformer: superjson,
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
  }
  return next({
    ctx: {
      user: ctx.user,
      db,
    },
  });
});
