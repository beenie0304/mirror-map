"use client";

import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";

const TABS = [
  {
    href: "/timeline",
    label: "タイムライン",
    icon: TimelineIcon,
  },
  {
    href: "/mypage",
    label: "マイページ",
    icon: MypageIcon,
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40
        bg-[#0f0e0c]/90 backdrop-blur-md
        border-t border-white/[0.06]
        pb-safe" // iOS safe area対応
    >
      <div className="flex max-w-lg mx-auto">
        {TABS.map((tab) => {
          const isActive = pathname.startsWith(tab.href);
          return (
            <button
              key={tab.href}
              onClick={() => router.push(tab.href)}
              className="flex-1 flex flex-col items-center justify-center
                py-3 gap-1 relative"
            >
              {/* アクティブインジケーター */}
              {isActive && (
                <motion.div
                  layoutId="bottomNavIndicator"
                  className="absolute top-0 left-1/4 right-1/4 h-px bg-[#c4a882]/60 rounded-full"
                  transition={{ type: "spring", damping: 30, stiffness: 400 }}
                />
              )}

              <tab.icon
                className={`w-5 h-5 transition-colors duration-200 ${
                  isActive ? "text-[#c4a882]" : "text-white/25"
                }`}
              />
              <span
                className={`text-[10px] tracking-wide transition-colors duration-200 ${
                  isActive
                    ? "text-[#c4a882]"
                    : "text-white/20"
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function TimelineIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" d="M4 6h16M4 10h10M4 14h13M4 18h8" />
    </svg>
  );
}

function MypageIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="8" r="3.5" />
      <path strokeLinecap="round" d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
    </svg>
  );
}
