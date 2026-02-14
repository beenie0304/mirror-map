"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { trpc } from "@/lib/trpc/client";
import { MessageBubble, SilentMessage } from "./MessageBubble";
import type { Conversation } from "@/db/schema";

interface ChatWindowProps {
  conversation: Conversation;
  onNewConversation?: () => void;
}

export function ChatWindow({ conversation }: ChatWindowProps) {
  const [input, setInput] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: messages = [], refetch } = trpc.chat.getMessages.useQuery({
    conversationId: conversation.id,
  });

  const sendMessage = trpc.chat.sendMessage.useMutation({
    onSuccess: () => {
      refetch();
      setInput("");
      // テキストエリアの高さをリセット
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    },
  });

  // 自動スクロール
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // テキストエリアの自動リサイズ
  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  };

  const handleSend = () => {
    if (!input.trim() || sendMessage.isPending) return;
    sendMessage.mutate({
      conversationId: conversation.id,
      content: input.trim(),
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0f0e0c]">
      {/* メッセージエリア */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-1">
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const meta = (msg.meta as { is_silent?: boolean }) ?? {};
            if (msg.role === "assistant" && meta.is_silent) {
              return (
                <SilentMessage
                  key={msg.id}
                  content={msg.content}
                  createdAt={new Date(msg.createdAt!)}
                />
              );
            }
            return (
              <MessageBubble
                key={msg.id}
                role={msg.role as "user" | "assistant"}
                content={msg.content}
                createdAt={new Date(msg.createdAt!)}
              />
            );
          })}
        </AnimatePresence>

        {/* 送信中インジケーター */}
        {sendMessage.isPending && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 px-4 py-3"
          >
            <TypingIndicator />
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* 入力エリア */}
      <div className="border-t border-white/5 bg-[#0f0e0c]/80 backdrop-blur-sm px-4 py-3">
        <div className="flex items-end gap-3">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            placeholder={
              conversation.entryType === "diary"
                ? "今日のことを..."
                : "何かを..."
            }
            rows={1}
            className="flex-1 resize-none bg-white/5 text-[#e8e4dc] placeholder-white/20
              rounded-2xl px-4 py-3 text-[15px] leading-relaxed
              border border-white/10 focus:border-white/20 outline-none
              transition-colors duration-200 min-h-[48px] max-h-[200px]
              font-['Noto_Serif_JP',serif]"
            style={{ height: "auto" }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sendMessage.isPending}
            className="w-10 h-10 rounded-full bg-[#c4a882] text-[#0f0e0c]
              flex items-center justify-center flex-shrink-0
              disabled:opacity-30 disabled:cursor-not-allowed
              transition-all duration-200 hover:bg-[#d4b890] active:scale-95"
          >
            <SendIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Sub Components ───────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex gap-1.5 px-4 py-3 rounded-2xl bg-white/5 w-fit">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-[#c4a882]/60"
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
          transition={{
            duration: 1.2,
            repeat: Infinity,
            delay: i * 0.2,
          }}
        />
      ))}
    </div>
  );
}

function SendIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}
