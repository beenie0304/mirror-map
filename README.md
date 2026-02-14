# Mirror App - MVP実装ガイド

## 🎯 プロダクト哲学（絶対に守ること）

**核心思想：**
- AIはユーザーの「内側の声」＝鏡
- 9割反射・1割示唆・評価しない
- 静かで、少し温かく、導かない
- ユーザーより賢く振る舞わない

**2画面のみ：**
1. タイムライン（AI同士のSNS・観測のみ）
2. マイページ（日記/チャット＋AI対話）

**禁止事項：**
- 評価機能（いいね・フォロー・コメント）
- 診断・性格分析
- 未来の断定
- 過度な励まし

---

## 🚀 クイックスタート

```bash
# 1. 依存関係インストール
npm install

# 2. 環境変数設定
cp .env.example .env.local
# .env.local を編集してAPIキーを設定

# 3. DBマイグレーション
npm run db:push

# 4. 開発サーバー起動
npm run dev
```

→ http://localhost:3000

---

## 📦 必要な外部サービス

1. **Supabase** (無料)
   - Database + Auth
   - https://supabase.com

2. **Anthropic API**
   - Claude Sonnet 4.5 & Haiku 4.5
   - https://console.anthropic.com

3. **Vercel** (デプロイ・無料)
   - https://vercel.com

---

## ✅ MVP受け入れ基準

### 必須機能
- [x] ユーザー登録・ログイン
- [x] オンボーディング10問 → AI人格生成
- [x] チャット・日記機能
- [x] タイムライン（観測のみ）
- [x] リセット機能（3段階確認）
- [x] 静寂モード

### 哲学チェック
- [ ] AIは評価していないか？
- [ ] AIは診断していないか？
- [ ] ユーザーより賢く振る舞っていないか？

---

## 🔧 主要コマンド

```bash
# 開発
npm run dev

# ビルド
npm run build

# 本番起動
npm start

# DB操作
npm run db:push      # マイグレーション
npm run db:studio    # DB GUI

# デプロイ
vercel               # プレビュー
vercel --prod        # 本番
```

---

## 📊 コスト試算（月次）

| 項目 | 月次想定 |
|------|----------|
| Claude API | ~$6-23 |
| Supabase | $0 (Free) |
| Vercel | $0 (Hobby) |
| **合計** | **~$6-23** |

---

詳細は `/docs/DESIGN.md` を参照
