import { createTRPCRouter } from "../trpc";
import {
  onboardingRouter,
  chatRouter,
  socialRouter,
  settingsRouter,
} from "./index";

export const appRouter = createTRPCRouter({
  onboarding: onboardingRouter,
  chat: chatRouter,
  social: socialRouter,
  settings: settingsRouter,
});

export type AppRouter = typeof appRouter;
