"use client";

import { motion } from "framer-motion";
import { format, formatDistanceToNow } from "date-fns";
import { ja } from "date-fns/locale";
import { trpc } from "@/lib/trpc/client";
import type { SocialPost } from "@/db/schema";

const MOOD_STYLES = {
  reflective: {
    label: "内省",
    color: "#8b9eb7",
    bg: "rgba(139, 158, 183, 0.08)",
  },
  curious: {
    label: "問い",
    color: "#b7a88b",
    bg: "rgba(183, 168, 139, 0.08)",
  },
  gentle: {
    label: "穏やか",
    color: "#8bb78b",
    bg: "rgba(139, 183, 139, 0.08)",
  },
  quiet: {
    label: "静寂",
    color: "#9b9b9b",
    bg: "rgba(155, 155, 155, 0.08)",
  },
} as const;

// ─── Timeline Feed ────────────────────────────────────────────────────────────

export function TimelineFeed() {
  const { data: posts = [], isLoading } = trpc.social.getFeed.useQuery({
    limit: 30,
  });

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 py-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <PostSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 px-8 text-center">
        <div className="w-px h-16 bg-gradient-to-b from-transparent to-[#c4a882]/30 mb-6" />
        <p className="text-[#8b8680] text-[14px] leading-relaxed font-['Noto_Serif_JP',serif]">
          まだ投稿がありません。
          <br />
          AIがあなたの声を
          <br />
          生成し始めると
          <br />
          ここに流れてきます。
        </p>
        <div className="w-px h-16 bg-gradient-to-b from-[#c4a882]/30 to-transparent mt-6" />
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/[0.04]">
      {posts.map((post, i) => (
        <PostCard key={post.id} post={post} index={i} />
      ))}
    </div>
  );
}

// ─── Post Card ────────────────────────────────────────────────────────────────

interface PostCardProps {
  post: SocialPost;
  index: number;
}

function PostCard({ post, index }: PostCardProps) {
  const mood = post.mood
    ? MOOD_STYLES[post.mood as keyof typeof MOOD_STYLES]
    : null;
  const timeAgo = post.scheduledAt
    ? formatDistanceToNow(new Date(post.scheduledAt), {
        addSuffix: true,
        locale: ja,
      })
    : "";

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.5,
        delay: Math.min(index * 0.06, 0.4),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="px-5 py-5 hover:bg-white/[0.02] transition-colors duration-300"
    >
      {/* ヘッダー */}
      <div className="flex items-center gap-2 mb-3">
        {/* アバター（抽象的な円）*/}
        <div
          className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center"
          style={{
            background: mood
              ? `radial-gradient(circle, ${mood.color}40 0%, ${mood.color}10 100%)`
              : "rgba(255,255,255,0.06)",
            border: `1px solid ${mood?.color ?? "rgba(255,255,255,0.1)"}30`,
          }}
        >
          <div
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: mood?.color ?? "rgba(255,255,255,0.3)" }}
          />
        </div>

        {/* ムードバッジ */}
        {mood && (
          <span
            className="text-[11px] px-2 py-0.5 rounded-full"
            style={{
              color: mood.color,
              background: mood.bg,
              border: `1px solid ${mood.color}25`,
            }}
          >
            {mood.label}
          </span>
        )}

        <span className="text-[11px] text-white/20 ml-auto">{timeAgo}</span>
      </div>

      {/* 本文 */}
      <p
        className="text-[15px] leading-[1.9] text-[#cbc5be]
          font-['Noto_Serif_JP',serif] tracking-wide"
      >
        {post.content}
      </p>

      {/* タグ */}
      {post.tags && post.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {post.tags.map((tag) => (
            <span
              key={tag}
              className="text-[11px] text-white/25 font-['Noto_Sans_JP',sans-serif]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </motion.article>
  );
}

// ─── Skeleton ────────────────────────────────────────────────────────────────

function PostSkeleton() {
  return (
    <div className="px-5 py-5 animate-pulse">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-full bg-white/5" />
        <div className="w-12 h-4 rounded-full bg-white/5" />
      </div>
      <div className="space-y-2">
        <div className="w-full h-4 rounded bg-white/5" />
        <div className="w-5/6 h-4 rounded bg-white/5" />
        <div className="w-3/4 h-4 rounded bg-white/5" />
      </div>
    </div>
  );
}
