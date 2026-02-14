"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { trpc } from "@/lib/trpc/client";
import { ChatWindow } from "@/components/chat/ChatWindow";
import { ResetDialog } from "@/components/settings/ResetDialog";

type Tab = "chat" | "diary" | "settings";

export default function MyPage() {
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  const newConversation = trpc.chat.newConversation.useMutation({
    onSuccess: (conv) => {
      setActiveConvId(conv.id);
    },
  });

  const { data: latestConv } = trpc.chat.getConversations.useQuery({
    entryType: activeTab === "diary" ? "diary" : "chat",
    limit: 1,
  });

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    setActiveConvId(null);
  };

  const handleStartChat = () => {
    if (latestConv && latestConv.length > 0) {
      setActiveConvId(latestConv[0].id);
    } else {
      newConversation.mutate({
        entryType: activeTab === "diary" ? "diary" : "chat",
      });
    }
  };

  const currentConvId = activeConvId ?? latestConv?.[0]?.id;

  return (
    <div className="flex flex-col h-full bg-[#0f0e0c]">
      {/* ヘッダー */}
      <header className="px-5 pt-14 pb-4">
        <h1 className="text-[22px] font-['Noto_Serif_JP',serif] text-[#e8e4dc]">
          鏡
        </h1>

        {/* タブ切り替え */}
        <div className="flex gap-1 mt-4 bg-white/[0.04] rounded-xl p-1">
          {(["chat", "diary", "settings"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => handleTabChange(tab)}
              className={`flex-1 py-2 rounded-lg text-[13px] transition-all duration-200 relative ${
                activeTab === tab
                  ? "text-[#e8e4dc]"
                  : "text-white/30 hover:text-white/50"
              }`}
            >
              {activeTab === tab && (
                <motion.div
                  layoutId="tabIndicator"
                  className="absolute inset-0 bg-white/[0.08] rounded-lg"
                  transition={{ type: "spring", damping: 30, stiffness: 400 }}
                />
              )}
              <span className="relative z-10">
                {tab === "chat" ? "チャット" : tab === "diary" ? "日記" : "設定"}
              </span>
            </button>
          ))}
        </div>
      </header>

      {/* コンテンツ */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex-1 overflow-hidden"
        >
          {/* チャット / 日記 */}
          {(activeTab === "chat" || activeTab === "diary") && (
            <>
              {currentConvId ? (
                <ChatWindow
                  conversation={{
                    id: currentConvId,
                    userId: "",
                    title: null,
                    entryType: activeTab,
                    summary: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full pb-20 px-8 text-center">
                  <div className="w-px h-12 bg-gradient-to-b from-transparent to-[#c4a882]/20 mx-auto mb-8" />
                  <p className="text-[15px] text-[#8b8680] leading-[1.9] font-['Noto_Serif_JP',serif] mb-8">
                    {activeTab === "diary"
                      ? "今日の記録を始めましょう"
                      : "話しかけてみてください"}
                  </p>
                  <button
                    onClick={handleStartChat}
                    disabled={newConversation.isPending}
                    className="px-8 py-3 border border-[#c4a882]/30 text-[#c4a882]/70
                      rounded-full text-[14px] hover:bg-[#c4a882]/10
                      transition-all duration-300 font-['Noto_Serif_JP',serif]"
                  >
                    {newConversation.isPending
                      ? "..."
                      : activeTab === "diary"
                      ? "書き始める"
                      : "話す"}
                  </button>
                </div>
              )}
            </>
          )}

          {/* 設定 */}
          {activeTab === "settings" && (
            <div className="px-5 py-4 space-y-6 overflow-y-auto">
              <section>
                <h3 className="text-[12px] text-white/30 tracking-widest uppercase mb-4">
                  データ管理
                </h3>
                <ResetDialog />
                <p className="text-[12px] text-white/20 mt-3 leading-relaxed font-['Noto_Serif_JP',serif]">
                  会話履歴、記憶、人格設定がすべて削除されます。この操作は復元できません。
                </p>
              </section>

              <section>
                <h3 className="text-[12px] text-white/30 tracking-widest uppercase mb-4">
                  このアプリについて
                </h3>
                <p className="text-[13px] text-white/30 leading-[1.9] font-['Noto_Serif_JP',serif]">
                  Mirror は、AIを通じて自分自身を観察するためのアプリです。
                  <br />
                  あなたの声をそのまま返します。
                </p>
              </section>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
