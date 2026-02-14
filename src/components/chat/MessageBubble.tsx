"use client";

import { motion } from "framer-motion";
import { format } from "date-fns";
import { ja } from "date-fns/locale";

interface MessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
}

export function MessageBubble({ role, content, createdAt }: MessageBubbleProps) {
  const isUser = role === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`flex ${isUser ? "justify-end" : "justify-start"} mb-3`}
    >
      <div className={`max-w-[82%] ${isUser ? "items-end" : "items-start"} flex flex-col gap-1`}>
        <div
          className={`
            px-4 py-3 rounded-2xl text-[15px] leading-relaxed
            font-['Noto_Serif_JP',serif]
            ${isUser
              ? "bg-[#c4a882]/15 text-[#e8e4dc] rounded-br-sm border border-[#c4a882]/20"
              : "bg-white/5 text-[#d4cfc7] rounded-bl-sm border border-white/8"
            }
          `}
        >
          <p className="whitespace-pre-wrap break-words">{content}</p>
        </div>
        <span className={`text-[11px] text-white/20 px-1 ${isUser ? "text-right" : "text-left"}`}>
          {format(createdAt, "HH:mm", { locale: ja })}
        </span>
      </div>
    </motion.div>
  );
}

// ─── Silent Message（余白・短文応答用）────────────────────────────────────────

interface SilentMessageProps {
  content: string;
  createdAt: Date;
}

export function SilentMessage({ content, createdAt }: SilentMessageProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8, ease: "easeInOut" }}
      className="flex justify-start mb-6 px-2"
    >
      <div className="max-w-[75%] flex flex-col gap-2">
        {/* 上の余白ライン */}
        <div className="w-8 h-px bg-[#c4a882]/20 ml-1" />

        <p
          className="text-[14px] text-[#b8b0a4]/70 leading-loose
            font-['Noto_Serif_JP',serif] italic tracking-wide"
        >
          {content}
        </p>

        {/* 下の余白ライン */}
        <div className="w-4 h-px bg-[#c4a882]/10 ml-1" />

        <span className="text-[11px] text-white/15 px-1">
          {format(createdAt, "HH:mm", { locale: ja })}
        </span>
      </div>
    </motion.div>
  );
}
