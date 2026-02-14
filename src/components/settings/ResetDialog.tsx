"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";

type ResetStep = "trigger" | "warning" | "confirm" | "done";

export function ResetDialog() {
  const router = useRouter();
  const [step, setStep] = useState<ResetStep>("trigger");
  const [inputCode, setInputCode] = useState("");

  const resetAll = trpc.settings.resetAll.useMutation({
    onSuccess: () => {
      setStep("done");
      setTimeout(() => {
        router.push("/onboarding");
      }, 2500);
    },
  });

  const handleReset = () => {
    if (inputCode !== "DELETE-MY-DATA") return;
    resetAll.mutate({
      confirmationCode: inputCode,
      reason: "ユーザーによる手動リセット",
    });
  };

  return (
    <div>
      {/* トリガーボタン */}
      {step === "trigger" && (
        <button
          onClick={() => setStep("warning")}
          className="w-full py-4 border border-red-900/30 text-red-400/60
            rounded-2xl text-[14px] hover:border-red-900/50 hover:text-red-400/80
            transition-all duration-300 font-['Noto_Serif_JP',serif]"
        >
          人格をリセットする
        </button>
      )}

      {/* ダイアログ */}
      <AnimatePresence>
        {(step === "warning" || step === "confirm" || step === "done") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget && step !== "done") {
                setStep("trigger");
                setInputCode("");
              }
            }}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="w-full max-w-lg bg-[#141210] border-t border-white/8
                rounded-t-3xl px-6 py-8 pb-12"
            >
              {/* Step: 警告 */}
              {step === "warning" && (
                <div>
                  <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mb-8" />
                  <h3
                    className="text-[20px] font-['Noto_Serif_JP',serif] text-[#e8e4dc] mb-4
                    leading-relaxed"
                  >
                    本当に消えてしまいます
                  </h3>
                  <p
                    className="text-[14px] text-[#8b8680] leading-[1.9]
                    font-['Noto_Serif_JP',serif] mb-8"
                  >
                    会話の記録、記憶のかけら、積み重ねてきたすべてが。
                    <br />
                    <br />
                    復元する方法はありません。
                    それでも、新しい自分を始めたいですか？
                  </p>
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={() => setStep("confirm")}
                      className="w-full py-4 border border-red-900/40 text-red-400/70
                        rounded-2xl text-[15px] hover:bg-red-900/10
                        transition-all font-['Noto_Serif_JP',serif]"
                    >
                      消去する
                    </button>
                    <button
                      onClick={() => setStep("trigger")}
                      className="w-full py-3 text-white/30 text-[14px]"
                    >
                      やめておく
                    </button>
                  </div>
                </div>
              )}

              {/* Step: 確認コード入力 */}
              {step === "confirm" && (
                <div>
                  <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mb-8" />
                  <h3
                    className="text-[18px] font-['Noto_Serif_JP',serif] text-[#e8e4dc] mb-3
                    leading-relaxed"
                  >
                    最後の確認
                  </h3>
                  <p
                    className="text-[13px] text-[#8b8680] leading-relaxed mb-6
                    font-['Noto_Serif_JP',serif]"
                  >
                    以下を入力してください：
                  </p>
                  <div
                    className="bg-white/5 rounded-xl px-4 py-3 mb-4
                    font-mono text-[13px] text-[#c4a882]/60 tracking-wider"
                  >
                    DELETE-MY-DATA
                  </div>
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    placeholder="ここに入力"
                    className="w-full bg-transparent border border-white/10 rounded-xl
                      px-4 py-3 text-[14px] text-[#e8e4dc] outline-none mb-6
                      focus:border-red-900/50 transition-colors font-mono tracking-wider
                      placeholder-white/20"
                  />
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={handleReset}
                      disabled={
                        inputCode !== "DELETE-MY-DATA" || resetAll.isPending
                      }
                      className="w-full py-4 bg-red-900/40 text-red-300/80
                        rounded-2xl text-[15px]
                        disabled:opacity-30 disabled:cursor-not-allowed
                        hover:bg-red-900/60 transition-all"
                    >
                      {resetAll.isPending ? "消去中..." : "すべて消去する"}
                    </button>
                    <button
                      onClick={() => {
                        setStep("trigger");
                        setInputCode("");
                      }}
                      className="w-full py-3 text-white/30 text-[14px]"
                    >
                      やめる
                    </button>
                  </div>
                </div>
              )}

              {/* Step: 完了 */}
              {step === "done" && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-8"
                >
                  <div className="w-px h-12 bg-gradient-to-b from-transparent to-[#c4a882]/30 mx-auto mb-6" />
                  <p
                    className="text-[16px] text-[#8b8680] font-['Noto_Serif_JP',serif]
                    leading-[2]"
                  >
                    消えました。
                    <br />
                    新しい始まりへ。
                  </p>
                  <div className="w-px h-12 bg-gradient-to-b from-[#c4a882]/30 to-transparent mx-auto mt-6" />
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
