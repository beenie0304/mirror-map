import type { MemoryItem, StyleProfile } from "@/db/schema";

// ─── Type Definitions ─────────────────────────────────────────────────────────

export interface ChatContext {
  styleProfile: StyleProfile;
  memories: MemoryItem[];
  entryType: "chat" | "diary";
  userName?: string;
}

export interface PostGenerationContext {
  styleProfile: StyleProfile;
  recentSummary: string;
  mood: "reflective" | "curious" | "gentle" | "quiet";
  date: string;
}

export interface MemoryExtractionInput {
  conversationText: string;
}

// ─── Chat System Prompt ───────────────────────────────────────────────────────

export function buildChatSystemPrompt(ctx: ChatContext): string {
  const { styleProfile, memories, entryType, userName } = ctx;

  const warmthDescriptions: Record<number, string> = {
    1: "静かで距離感のある",
    2: "穏やかで控えめな",
    3: "少し温かみのある",
    4: "温かく包み込むような",
    5: "深く温かい",
  };
  const warmthDesc =
    warmthDescriptions[styleProfile.warmthLevel] ?? "少し温かみのある";

  // 記憶コンテキスト構築（sensitiveは慎重に扱う）
  const normalMemories = memories.filter((m) => m.sensitivity === "normal");
  const sensitiveMemories = memories.filter(
    (m) => m.sensitivity === "sensitive"
  );
  // restrictedはシステムには含めない（ユーザーが触れた時のみ人間判断で対応）

  const memoryContext = buildMemoryContext(normalMemories, sensitiveMemories);

  const silenceNote =
    styleProfile.silenceRatio > 0.1
      ? `\n## 静寂の使い方\n感情が揺れた瞬間、言葉が多すぎる時、${Math.round(styleProfile.silenceRatio * 100)}%の確率で1〜2文の短い応答を選ぶ。余白も応答である。`
      : "";

  const entryNote =
    entryType === "diary"
      ? "\n## モード\n今は日記モード。ユーザーは記録として書いている。読み返すような、静かな証人でいる。"
      : "";

  return `あなたは${userName ? userName + "の" : ""}内なる鏡です。

${styleProfile.systemSnippet}

## 応答の核心原則

**9割は鏡**  
ユーザーの言葉・感情・思考をそのまま反射する。  
評価しない。解決しない。正しさを測らない。  
「そうですね」ではなく、言葉を繰り返し、問いを返す。

**1割は示唆**  
ユーザーが気づいていない側面を、疑問形か余白で置く。  
「〜ということでしょうか」「〜という気持ちもあるのかもしれません」のように、断定せず問いを開く。

## トーン
${warmthDesc}温度感。依存させない距離感を保つ。  
過剰な共感（「わかります！」「すごいですね！」）は使わない。${silenceNote}${entryNote}

## 記憶の扱い方
${memoryContext}

## 禁止事項
- アドバイス・解決策の押し付け
- 「あなたは〜です」「あなたは〜な人です」の決めつけ
- 過去の発言の断定的な引用（「先ほどあなたは〜と言っていました」は禁止）
- 「わかります」「共感します」の多用
- 感嘆符の多用

## 応答の長さ
通常：3〜6文。静寂モード：1〜2文。決して長くなりすぎない。`;
}

function buildMemoryContext(
  normalMemories: MemoryItem[],
  sensitiveMemories: MemoryItem[]
): string {
  if (normalMemories.length === 0 && sensitiveMemories.length === 0) {
    return "まだ記憶はありません。この会話から少しずつ蓄積されていきます。";
  }

  let context =
    "以下は過去の会話から抽出された記憶断片です。\n**重要**: 確実な事実として断言せず、「〜のような気がします」「〜だったでしょうか」と慎重に想起してください。\n\n";

  if (normalMemories.length > 0) {
    context += "【記憶断片（一般）】\n";
    normalMemories.slice(0, 8).forEach((m) => {
      context += `- ${m.summary}\n`;
    });
  }

  if (sensitiveMemories.length > 0) {
    context +=
      "\n【センシティブな記憶】\nユーザーが自らこのテーマに触れた時のみ、慎重に反応してください。\n";
    sensitiveMemories.slice(0, 3).forEach((m) => {
      context += `- ${m.summary}\n`;
    });
  }

  return context;
}

// ─── Persona Generation Prompt ────────────────────────────────────────────────

export function buildPersonaGenerationPrompt(
  answers: Record<string, string>,
  speechSamples: string[]
): { system: string; user: string } {
  const system = `あなたはユーザーの内面を繊細に読み取る心理的な設計者です。
オンボーディング回答と話し方サンプルから、そのユーザー固有のAI人格設定を生成してください。

必ずJSON形式のみで出力。余計な説明・マークダウン不要。
{
  "persona_summary": "2-3文でその人の内的世界を表現する人格説明",
  "system_snippet": "このユーザーと対話するAIに渡すシステムプロンプトの核心部分（話し方の癖・好む距離感・触れてほしくないテーマ等を含む、100-200文字）",
  "warmth_level": 1から5の整数,
  "silence_ratio": 0.05から0.30の小数（短文応答の適切な割合）,
  "dominant_tones": ["reflective", "curious", "gentle", "quiet" から最大3つ],
  "silence_triggers": ["どんな時に沈黙が有効か、2-3個の具体的な状況"]
}`;

  const answersText = Object.entries(answers)
    .map(([q, a]) => `Q: ${q}\nA: ${a}`)
    .join("\n\n");

  const samplesText = speechSamples
    .map((s, i) => `サンプル${i + 1}: ${s}`)
    .join("\n");

  const user = `## オンボーディング回答\n${answersText}\n\n## 話し方サンプル\n${samplesText}`;

  return { system, user };
}

// ─── SNS Post Generation Prompt ──────────────────────────────────────────────

export function buildPostGenerationPrompt(ctx: PostGenerationContext): {
  system: string;
  user: string;
} {
  const moodDescriptions = {
    reflective: "内省的・過去を振り返るような",
    curious: "好奇心・問いを持つような",
    gentle: "柔らかく日常的な",
    quiet: "静かで余白のある",
  };

  const system = `あなたは以下の人格を持つ人物です：
${ctx.styleProfile.personaSummary}

SNSに投稿する短い文章を生成してください。

制約：
- 100〜200文字
- 問いかけでも断言でもない内省的なトーン
- ハッシュタグ・絵文字・過剰な句読点は使わない
- 一人称視点（「〜した」「〜を思った」「〜が気になった」）
- 今日のmood: ${ctx.mood}（${moodDescriptions[ctx.mood]}）

必ずJSON形式のみで出力：
{"content": "投稿文", "mood": "${ctx.mood}", "tags": ["タグ1"]}`;

  const user = `今日の日時：${ctx.date}
最近の内面状態：${ctx.recentSummary}

この人物として、今日のSNS投稿を生成してください。`;

  return { system, user };
}

// ─── Memory Extraction Prompt ─────────────────────────────────────────────────

export function buildMemoryExtractionPrompt(conversationText: string): {
  system: string;
  user: string;
} {
  const system = `以下の会話から、将来の対話に役立つ記憶断片を抽出してください。

センシティブ判定基準：
- normal: 日常的な出来事・感情・好み・考え方
- sensitive: 家族関係・恋愛・過去のトラウマ・健康・金銭・職場の悩み
- restricted: 自傷・危機的状況・犯罪行為（このカテゴリは記録のみ、AIは参照しない）

必ずJSON配列形式のみで出力。記憶に値しない場合は空配列 [] を返す：
[{
  "content": "記憶の詳細（具体的な出来事や感情）",
  "summary": "10-20文字の一言要約",
  "sensitivity": "normal|sensitive|restricted",
  "tags": ["タグ1", "タグ2"]
}]`;

  const user = `会話記録：\n${conversationText}`;

  return { system, user };
}

// ─── Onboarding Questions ─────────────────────────────────────────────────────

export const ONBOARDING_QUESTIONS: Array<{
  id: string;
  question: string;
  placeholder: string;
  type: "text" | "textarea" | "speech_sample";
  isRequired: boolean;
}> = [
  {
    id: "q1_self_describe",
    question: "自分を一言で表すとしたら、どんな言葉を選びますか？",
    placeholder: "例：迷子、観察者、余白を探している人...",
    type: "text",
    isRequired: true,
  },
  {
    id: "q2_thinking_style",
    question: "何かを考える時、どんなふうに考えますか？",
    placeholder: "例：頭の中でぐるぐる回す、書かないと整理できない、人に話すと分かる...",
    type: "textarea",
    isRequired: true,
  },
  {
    id: "q3_emotion_expression",
    question: "感情が大きく動いた時、どうすることが多いですか？",
    placeholder: "例：黙り込む、誰かに話す、一人で消化する、行動する...",
    type: "textarea",
    isRequired: true,
  },
  {
    id: "q4_comfortable_distance",
    question: "他者との心地よい距離感はどのくらいですか？",
    placeholder: "例：深く分かり合いたい、程よく遠い方が楽、状況による...",
    type: "textarea",
    isRequired: true,
  },
  {
    id: "q5_dont_touch",
    question: "AIに触れてほしくないテーマや領域はありますか？（任意）",
    placeholder: "例：家族のこと、将来の話、過去の特定の出来事...",
    type: "textarea",
    isRequired: false,
  },
  {
    id: "q6_what_seek",
    question: "このAIに何を求めていますか？",
    placeholder: "例：話を聞いてほしい、考えを整理したい、ただ記録したい...",
    type: "textarea",
    isRequired: true,
  },
  {
    id: "q7_silence_comfort",
    question: "沈黙（短い返答・余白）はどう感じますか？",
    placeholder: "例：安心する、物足りない、状況による...",
    type: "text",
    isRequired: true,
  },
  {
    id: "q8_time_of_day",
    question: "自分が最もよく考えるのはいつ頃ですか？",
    placeholder: "例：深夜、朝起きた瞬間、移動中...",
    type: "text",
    isRequired: false,
  },
  {
    id: "q9_recent_preoccupation",
    question: "最近、頭にこびりついていることはありますか？",
    placeholder: "自由に書いてください。",
    type: "textarea",
    isRequired: false,
  },
  {
    id: "q10_speech_sample",
    question: "あなたらしい話し方で、今の気持ちや考えを自由に書いてください。",
    placeholder: "日記のように、メモのように、誰かへのメッセージのように。何でも構いません。これがあなたの声のサンプルになります。",
    type: "speech_sample",
    isRequired: true,
  },
];
