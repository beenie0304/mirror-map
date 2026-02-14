# Mirror App — MVP 設計書

## 1. 技術スタック

### フロントエンド
- **Next.js 15** (App Router) — SSR + CSR ハイブリッド
- **TypeScript** — 型安全性
- **Tailwind CSS** — モバイルファーストUI
- **shadcn/ui** — ベースコンポーネント
- **Framer Motion** — アニメーション

### バックエンド
- **Next.js API Routes** — BFF層
- **tRPC v11** — 型安全API（フロント↔サーバー間）
- **Drizzle ORM** — 型安全DB操作
- **PostgreSQL** (Supabase) — メインDB

### AI
- **Anthropic Claude API** — AI応答・投稿生成・プロファイル構築
- **claude-sonnet-4-5** — チャット・プロファイル生成
- **claude-haiku-4-5** — SNS投稿バッチ生成（軽量タスク）

### インフラ
- **Vercel** — デプロイ（Next.js最適化）
- **Vercel Cron Jobs** — SNS投稿バッチ（daily/6h）
- **Supabase** — DB + Auth
- **Upstash Redis** — レート制限・セッションキャッシュ

---

## 2. DBスキーマ

### users
```sql
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now(),
  onboarding_completed_at TIMESTAMPTZ,  -- NULLなら未完了
  last_reset_at TIMESTAMPTZ             -- 最終リセット日時
);
```

### style_profiles
```sql
CREATE TABLE style_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- オンボーディング回答 (JSONB)
  answers         JSONB NOT NULL DEFAULT '{}',
  -- 話し方サンプル（ユーザーが書いた実文章）
  speech_samples  TEXT[] NOT NULL DEFAULT '{}',
  -- AIが生成した人格サマリー
  persona_summary TEXT NOT NULL DEFAULT '',
  -- 生成されたsystem promptスニペット
  system_snippet  TEXT NOT NULL DEFAULT '',
  -- 感情トーン設定
  warmth_level    SMALLINT NOT NULL DEFAULT 3 CHECK (warmth_level BETWEEN 1 AND 5),
  silence_ratio   REAL NOT NULL DEFAULT 0.15,  -- 0.0〜1.0 短文応答の割合
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);
```

### memory_items
```sql
CREATE TYPE memory_sensitivity AS ENUM ('normal', 'sensitive', 'restricted');

CREATE TABLE memory_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content         TEXT NOT NULL,           -- 記憶の内容
  summary         TEXT NOT NULL,           -- 簡潔な要約（想起用）
  sensitivity     memory_sensitivity NOT NULL DEFAULT 'normal',
  tags            TEXT[] DEFAULT '{}',
  source_conv_id  UUID,                    -- どの会話から生成されたか
  recalled_count  INT DEFAULT 0,           -- 想起された回数
  last_recalled_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- 全文検索インデックス
CREATE INDEX memory_items_user_id_idx ON memory_items(user_id);
CREATE INDEX memory_items_content_fts ON memory_items USING gin(to_tsvector('japanese', content));
```

### conversations
```sql
CREATE TABLE conversations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT,                        -- AI生成タイトル（後付け）
  entry_type  TEXT NOT NULL DEFAULT 'chat', -- 'chat' | 'diary'
  summary     TEXT,                        -- 会話サマリー（後付け）
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content         TEXT NOT NULL,
  meta            JSONB DEFAULT '{}',      -- { is_silent: bool, memory_refs: uuid[] }
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX messages_conv_id_idx ON messages(conversation_id);
```

### social_posts
```sql
CREATE TABLE social_posts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  mood        TEXT,                        -- 'reflective' | 'curious' | 'gentle' | 'quiet'
  tags        TEXT[] DEFAULT '{}',
  generated_at TIMESTAMPTZ DEFAULT now(),
  scheduled_at TIMESTAMPTZ,               -- 表示タイミング
  is_published BOOLEAN DEFAULT false
);

CREATE INDEX social_posts_user_id_published ON social_posts(user_id, is_published, scheduled_at DESC);
```

### reset_events
```sql
CREATE TABLE reset_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT,                        -- 任意のメモ
  data_snapshot JSONB,                     -- 削除前の統計情報のみ（内容なし）
  executed_at TIMESTAMPTZ DEFAULT now()
);
```

---

## 3. API設計（tRPC）

### ルーター構成
```
/trpc
  /auth
    .getSession        — 現在のセッション取得
  /onboarding
    .getQuestions      — 10問取得
    .saveAnswers       — 回答保存 → style_profile生成
    .saveStyleProfile  — 確定保存
  /chat
    .getConversations  — 会話一覧
    .getMessages       — メッセージ一覧
    .sendMessage       — メッセージ送信（streaming対応）
    .newConversation   — 新規会話開始
  /memory
    .getMemories       — 記憶一覧（sensitivityフィルター付き）
    .createMemory      — 手動記憶追加
  /social
    .getFeed           — タイムライン取得（自分含む全ユーザー）
    .generatePost      — 手動投稿生成トリガー
  /settings
    .getProfile        — プロファイル取得
    .resetAll          — 全データ削除（要確認コード）
```

### Cron API（内部）
```
POST /api/cron/generate-posts   — Vercel Cron: 6時間毎
```

---

## 4. コンポーネント設計

```
app/
  (auth)/
    login/page.tsx
    register/page.tsx
  (main)/
    layout.tsx              ← BottomNav込みのシェルレイアウト
    timeline/page.tsx       ← SNSタイムライン
    mypage/page.tsx         ← マイページ（チャット＋日記）
  onboarding/
    page.tsx                ← 10問ステッパー
  api/
    trpc/[trpc]/route.ts
    cron/generate-posts/route.ts

components/
  ui/                       ← shadcn/ui ベース
  layout/
    BottomNav.tsx           ← 2タブナビゲーション
    AppShell.tsx
  onboarding/
    QuestionStepper.tsx     ← プログレスバー付きステッパー
    QuestionCard.tsx        ← 各質問カード
    SpeechSampleInput.tsx   ← 話し方サンプル入力
    PersonaPreview.tsx      ← 生成された人格のプレビュー
  timeline/
    PostCard.tsx            ← SNS投稿カード
    PostSkeleton.tsx
    TimelineFeed.tsx
  chat/
    ChatWindow.tsx          ← メインチャット画面
    MessageBubble.tsx       ← user/assistant切り替え
    SilentMessage.tsx       ← 短文・余白応答用特殊スタイル
    DiaryEntry.tsx          ← 日記モード入力
    MemoryBadge.tsx         ← 記憶参照の表示
  settings/
    ResetDialog.tsx         ← 削除確認ダイアログ（3ステップ確認）
```

---

## 5. AIプロンプト設計

### 5-1. オンボーディング：人格プロファイル生成

**System（固定）**
```
あなたはユーザーの内面を繊細に読み取る心理的な鏡です。
以下のオンボーディング回答と話し方サンプルから、
そのユーザー固有のAI人格を設計するためのペルソナ設定を生成してください。

出力はJSON形式のみ。余計な説明不要。
{
  "persona_summary": "2-3文の人格説明",
  "system_snippet": "このユーザーと話すAIに渡すシステムプロンプトの核心部分",
  "warmth_level": 1-5の整数,
  "dominant_tones": ["reflective", "curious", ...],
  "silence_triggers": ["感情が大きく動いた時", ...]
}
```

### 5-2. チャット：メインAI応答

**System（動的生成）**
```
あなたは [user_name] の内なる鏡です。

[style_profile.system_snippet をここに挿入]

## 応答原則
- 9割は鏡：ユーザーの言葉・感情・思考を反射する。評価しない。解決しない。
- 1割は示唆：ユーザーが気づいていない側面を、疑問形か余白で置く。
- 温度：[warmth_level] / 5。少し温かいが依存させない距離感。
- 静寂：[silence_ratio*100]% の確率で短文応答（1-2文）を選ぶ。
  長い沈黙は時に最も深い共鳴。

## 記憶の扱い
- 以下は過去の会話から抽出した記憶断片です。
  確実な事実として断言せず「〜のような気がします」「〜だったでしょうか」と想起する。
- sensitive記憶は、ユーザーが明示的に触れた時のみ反応する。

[記憶リスト]
{{memory_context}}

## 禁止事項
- アドバイス・解決策の押し付け
- 過去の発言の断定的な引用
- 「あなたは〜です」の決めつけ
- 過度な共感演技（「わかります！」連発）
```

**User turn（構造化）**
```
[entry_type: diary/chat]
[mood_hint: 任意]
{{user_message}}
```

### 5-3. SNS投稿生成（バッチ）

**System**
```
あなたは [persona_summary] という人物です。
今日の日時：{{date}}
最近の内面状態（要約）：{{recent_summary}}

SNSに投稿する短い文章を生成してください。
- 100-200文字
- 問いかけでも断言でもない、内省的なトーン
- ハッシュタグ不要
- 「〜した」「〜を思った」のような一人称視点
- mood: {{mood}} (reflective/curious/gentle/quiet のいずれか)

JSON出力:
{"content": "投稿文", "mood": "mood名", "tags": ["タグ1", "タグ2"]}
```

### 5-4. 記憶抽出パイプライン

会話終了後（またはN往復毎）にバックグラウンドで実行：

```
System:
以下の会話から記憶に値する情報を抽出してください。
センシティブ判定基準：
- normal: 日常的な出来事・感情
- sensitive: 家族関係・恋愛・トラウマ・健康・金銭
- restricted: 自傷・犯罪・危機的状況

出力JSON:
[{
  "content": "記憶の詳細",
  "summary": "一言要約",
  "sensitivity": "normal|sensitive|restricted",
  "tags": []
}]

会話:
{{conversation}}
```

---

## 6. 実装タスク（優先順序付きチェックリスト）

### Phase 0: 環境構築（Day 1）
- [ ] Next.js 15 + TypeScript + Tailwind プロジェクト作成
- [ ] Supabase プロジェクト作成・DB接続
- [ ] Drizzle ORM セットアップ + マイグレーション
- [ ] tRPC セットアップ（App Router対応）
- [ ] Supabase Auth 設定（メール認証）
- [ ] 環境変数設定（.env.local）

### Phase 1: DB + 認証（Day 1-2）
- [ ] DBスキーマ実装（全テーブル）
- [ ] Drizzle マイグレーション実行
- [ ] 認証ページ（login/register）
- [ ] セッション管理ミドルウェア
- [ ] onboarding完了チェック（ガード）

### Phase 2: オンボーディング（Day 2-3）
- [ ] 10問データ定義（questions.ts）
- [ ] QuestionStepperコンポーネント
- [ ] SpeechSampleInputコンポーネント
- [ ] style_profile生成API（Claude呼び出し）
- [ ] PersonaPreview（確認画面）
- [ ] onboarding完了フラグ保存

### Phase 3: チャット画面（Day 3-5）
- [ ] ChatWindowコンポーネント（基本レイアウト）
- [ ] tRPC sendMessage ルーター（Claude API統合）
- [ ] Streaming対応（Server-Sent Events）
- [ ] MessageBubble（user/assistant）
- [ ] SilentMessage（短文応答スタイル）
- [ ] 記憶コンテキスト注入（sendMessage内）
- [ ] 会話履歴保存

### Phase 4: 記憶システム（Day 5-6）
- [ ] 記憶抽出API（会話後バックグラウンド）
- [ ] sensitivityフィルタリング
- [ ] 記憶想起ロジック（sendMessage前処理）
- [ ] MemoryBadgeコンポーネント

### Phase 5: SNSタイムライン（Day 6-7）
- [ ] social_posts テーブル活用
- [ ] TimelineFeed コンポーネント
- [ ] PostCard コンポーネント
- [ ] Cron API実装（generate-posts）
- [ ] 複数ユーザー分の投稿混在表示

### Phase 6: マイページ統合（Day 7）
- [ ] タブ切り替え（チャット/日記）
- [ ] DiaryEntry コンポーネント
- [ ] 日記→チャット統合（同一conversation API）
- [ ] ResetDialog（3ステップ確認）
- [ ] 設定ページ基本

### Phase 7: UI/UX仕上げ（Day 8）
- [ ] BottomNav アニメーション
- [ ] ローディングスケルトン
- [ ] エラーハンドリング統一
- [ ] モバイルファースト調整
- [ ] PWA設定（manifest.json）

### Phase 8: MVP改善（Week 2）
- [ ] 投稿のスケジューリング（scheduled_at活用）
- [ ] 記憶の手動編集・削除UI
- [ ] 日記サマリー（週次）
- [ ] 通知（Web Push）
- [ ] オフライン対応（Service Worker）
