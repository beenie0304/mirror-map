#!/bin/bash
set -e

echo "🎨 Mirror App - MVP Setup Script"
echo "================================="
echo ""

# 1. 依存関係チェック
echo "📦 Checking dependencies..."
command -v node >/dev/null 2>&1 || { echo "❌ Node.js is required but not installed."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "❌ npm is required but not installed."; exit 1; }
echo "✅ Node.js and npm are installed"
echo ""

# 2. 依存関係インストール
echo "📦 Installing dependencies..."
npm install
echo "✅ Dependencies installed"
echo ""

# 3. 環境変数確認
if [ ! -f .env.local ]; then
    echo "⚠️  .env.local not found"
    echo "📝 Creating from .env.example..."
    cp .env.example .env.local
    echo "✅ .env.local created"
    echo ""
    echo "⚠️  IMPORTANT: Edit .env.local with your actual API keys before continuing!"
    echo ""
    echo "Required keys:"
    echo "  - ANTHROPIC_API_KEY"
    echo "  - DATABASE_URL"
    echo "  - NEXT_PUBLIC_SUPABASE_URL"
    echo "  - NEXT_PUBLIC_SUPABASE_ANON_KEY"
    echo ""
    read -p "Press ENTER after you've edited .env.local..."
else
    echo "✅ .env.local exists"
fi
echo ""

# 4. 環境変数検証
echo "🔍 Validating environment variables..."
source .env.local

if [ -z "$ANTHROPIC_API_KEY" ]; then
    echo "❌ ANTHROPIC_API_KEY is not set"
    exit 1
fi

if [ -z "$DATABASE_URL" ]; then
    echo "❌ DATABASE_URL is not set"
    exit 1
fi

if [ -z "$NEXT_PUBLIC_SUPABASE_URL" ]; then
    echo "❌ NEXT_PUBLIC_SUPABASE_URL is not set"
    exit 1
fi

echo "✅ Environment variables validated"
echo ""

# 5. DBマイグレーション
echo "🗄️  Running database migration..."
npm run db:push
echo "✅ Database schema created"
echo ""

# 6. 完了
echo "🎉 Setup complete!"
echo ""
echo "Next steps:"
echo "  1. Start dev server: npm run dev"
echo "  2. Open http://localhost:3000"
echo "  3. Create an account and start onboarding"
echo ""
echo "For deployment:"
echo "  vercel --prod"
echo ""
