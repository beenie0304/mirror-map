"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { ONBOARDING_QUESTIONS } from "@/lib/prompts";

interface Answers {
  [key: string]: string;
}

export function OnboardingStepper() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedPersona, setGeneratedPersona] = useState<{
    persona_summary: string;
    system_snippet: string;
    warmth_level: number;
    silence_ratio: number;
  } | null>(null);

  const currentQ = ONBOARDING_QUESTIONS[step];
  const progress = ((step) / (ONBOARDING_QUESTIONS.length - 1)) * 100;
  const isLastStep = step === ONBOARDING_QUESTIONS.length - 1;
  const isConfirmStep = generatedPersona !== null;

  const generatePersona = trpc.onboarding.generatePersona.useMutation();
  const saveProfile = trpc.onboarding.saveProfile.useMutation({
    onSuccess: () => {
      router.push("/timeline");
    },
  });

  const handleNext = async () => {
    const currentAnswer = answers[currentQ.id] ?? "";
    if (currentQ.isRequired && !currentAnswer.trim()) return;

    if (isLastStep) {
      // ペルソナ生成
      setIsGenerating(true);
      const speechSamples = [answers["q10_speech_sample"] ?? ""].filter(
        Boolean
      );
      const result = await generatePersona.mutateAsync({
        answers,
        speechSamples,
      });
      setGeneratedPersona(result);
      setIsGenerating(false);
    } else {
      setStep((s) => s + 1);
    }
  };

  const handleConfirm = () => {
    if (!generatedPersona) return;
    const speechSamples = [answers["q10_speech_sample"] ?? ""].filter(Boolean);
    saveProfile.mutate({
      answers,
      speechSamples,
      personaSummary: generatedPersona.persona_summary,
      systemSnippet: generatedPersona.system_snippet,
      warmthLevel: generatedPersona.warmth_level,
      silenceRatio: generatedPersona.silence_ratio,
    });
  };

  const handleBack = () => {
    if (isConfirmStep) {
      setGeneratedPersona(null);
    } else if (step > 0) {
      setStep((s) => s - 1);
    }
  };

  // ─── ペルソナ確認画面 ─────────────────────────────────────────────────
  if (isConfirmStep && generatedPersona) {
    return (
      <div className="flex flex-col h-full bg-[#0f0e0c] px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex-1 flex flex-col"
        >
          <div className="mb-8">
            <p className="text-[11px] text-[#c4a882]/60 tracking-widest uppercase mb-3">
              あなたの鏡
            </p>
            <h2 className="text-[22px] font-['Noto_Serif_JP',serif] text-[#e8e4dc] leading-relaxed">
              こんな感じでしょうか
            </h2>
          </div>

          {/* ペルソナサマリー */}
          <div className="bg-white/[0.04] border border-white/[0.08] rounded-2xl p-5 mb-6">
            <p className="text-[15px] text-[#cbc5be] leading-[1.9] font-['Noto_Serif_JP',serif]">
              {generatedPersona.persona_summary}
            </p>
          </div>

          {/* 温度感インジケーター */}
          <div className="mb-4">
            <p className="text-[12px] text-white/30 mb-2">温度感</p>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    n <= generatedPersona.warmth_level
                      ? "bg-[#c4a882]"
                      : "bg-white/10"
                  }`}
                />
              ))}
            </div>
          </div>

          <p className="text-[12px] text-white/30 mt-2">
            この設定はいつでも変更できます。リセットすると再設定になります。
          </p>

          <div className="mt-auto pt-8 flex flex-col gap-3">
            <button
              onClick={handleConfirm}
              disabled={saveProfile.isPending}
              className="w-full py-4 bg-[#c4a882] text-[#0f0e0c] rounded-2xl
                text-[16px] font-medium tracking-wide
                disabled:opacity-50 transition-all hover:bg-[#d4b890] active:scale-[0.98]"
            >
              {saveProfile.isPending ? "設定中..." : "はじめる"}
            </button>
            <button
              onClick={handleBack}
              className="w-full py-3 text-white/30 text-[14px]"
            >
              やり直す
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ─── 生成中画面 ──────────────────────────────────────────────────────
  if (isGenerating) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#0f0e0c]">
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-center"
        >
          <div className="w-12 h-12 rounded-full border border-[#c4a882]/30 mx-auto mb-6 flex items-center justify-center">
            <motion.div
              animate={{ scale: [0.8, 1.1, 0.8] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="w-4 h-4 rounded-full bg-[#c4a882]/40"
            />
          </div>
          <p className="text-[14px] text-[#8b8680] font-['Noto_Serif_JP',serif]">
            あなたの声を読んでいます...
          </p>
        </motion.div>
      </div>
    );
  }

  // ─── 質問ステップ ─────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full bg-[#0f0e0c] px-6 py-8">
      {/* プログレスバー */}
      <div className="mb-8">
        <div className="w-full h-px bg-white/8 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-[#c4a882]/60 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          />
        </div>
        <p className="text-[11px] text-white/20 mt-2">
          {step + 1} / {ONBOARDING_QUESTIONS.length}
        </p>
      </div>

      {/* 質問 */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
          className="flex-1 flex flex-col"
        >
          <div className="mb-6">
            {!currentQ.isRequired && (
              <span className="text-[11px] text-white/20 mb-2 block">
                任意
              </span>
            )}
            <h2 className="text-[19px] font-['Noto_Serif_JP',serif] text-[#e8e4dc] leading-relaxed">
              {currentQ.question}
            </h2>
          </div>

          {/* 入力フィールド */}
          <textarea
            value={answers[currentQ.id] ?? ""}
            onChange={(e) =>
              setAnswers((prev) => ({
                ...prev,
                [currentQ.id]: e.target.value,
              }))
            }
            placeholder={currentQ.placeholder}
            rows={currentQ.type === "speech_sample" ? 6 : 3}
            className="w-full bg-white/[0.04] border border-white/[0.08]
              rounded-2xl px-4 py-3 text-[15px] text-[#e8e4dc]
              placeholder-white/20 leading-relaxed resize-none outline-none
              focus:border-[#c4a882]/30 transition-colors
              font-['Noto_Serif_JP',serif]"
          />

          {currentQ.type === "speech_sample" && (
            <p className="text-[12px] text-white/25 mt-2 leading-relaxed">
              文体・言葉の癖・句読点の使い方。これがあなたの声になります。
            </p>
          )}
        </motion.div>
      </AnimatePresence>

      {/* ナビゲーション */}
      <div className="mt-auto pt-8 flex flex-col gap-3">
        <button
          onClick={handleNext}
          disabled={
            (currentQ.isRequired && !(answers[currentQ.id] ?? "").trim()) ||
            generatePersona.isPending
          }
          className="w-full py-4 bg-[#c4a882]/90 text-[#0f0e0c] rounded-2xl
            text-[16px] font-medium tracking-wide
            disabled:opacity-30 disabled:cursor-not-allowed
            transition-all hover:bg-[#c4a882] active:scale-[0.98]"
        >
          {isLastStep ? "鏡を作る" : "次へ"}
        </button>

        {step > 0 && (
          <button
            onClick={handleBack}
            className="w-full py-3 text-white/30 text-[14px]"
          >
            戻る
          </button>
        )}
      </div>
    </div>
  );
}
