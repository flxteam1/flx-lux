#!/usr/bin/env bash
# 洛曦 LUX 一键部署（macOS / Linux）
# 用法：bash deploy.sh
# 需要：Node.js 18+、Cloudflare 账号、一个 DeepSeek（或任意 OpenAI 兼容）API Key
set -euo pipefail

PROJECT="${PROJECT:-flx-lux}"
DB_NAME="${DB_NAME:-flx-lux-db}"
VECTOR_INDEX="${VECTOR_INDEX:-flx-lux-memory-v1}"
VECTOR_DIMENSIONS="${VECTOR_DIMENSIONS:-1024}"

step() { printf "\n==> %s\n" "$1"; }
ask() { local label="$1" default="${2:-}"; local value; read -r -p "$label${default:+ [$default]}: " value; printf "%s" "${value:-$default}"; }
ask_secret() { local label="$1" value; read -r -s -p "$label: " value; echo >&2; printf "%s" "$value"; }
set_toml() { perl -0pi -e "s/\Q$2\E/$3/g" wrangler.toml; }
json_field() { python3 -c "import json,sys; data=json.load(sys.stdin); print(next((x.get('$1','') for x in data if x.get('name')=='$2'), ''))" 2>/dev/null || true; }

step "检查环境"
node --version
npx --yes wrangler --version

step "Cloudflare 凭据"
TOKEN="${CLOUDFLARE_API_TOKEN:-}"
[ -n "$TOKEN" ] || TOKEN="$(ask_secret "CLOUDFLARE_API_TOKEN")"
[ -n "$TOKEN" ] || { echo "缺少 CLOUDFLARE_API_TOKEN"; exit 1; }
export CLOUDFLARE_API_TOKEN="$TOKEN"
ACCOUNT="${CLOUDFLARE_ACCOUNT_ID:-}"
[ -n "$ACCOUNT" ] || ACCOUNT="$(ask "CLOUDFLARE_ACCOUNT_ID")"
[ -n "$ACCOUNT" ] || { echo "缺少 CLOUDFLARE_ACCOUNT_ID"; exit 1; }
export CLOUDFLARE_ACCOUNT_ID="$ACCOUNT"
set_toml "YOUR_CLOUDFLARE_ACCOUNT_ID" "$ACCOUNT"

step "创建 D1 数据库"
DB_ID="$(npx --yes wrangler d1 list --json 2>/dev/null | json_field uuid "$DB_NAME")"
if [ -z "$DB_ID" ]; then
  npx --yes wrangler d1 create "$DB_NAME"
  DB_ID="$(npx --yes wrangler d1 list --json 2>/dev/null | json_field uuid "$DB_NAME")"
fi
[ -n "$DB_ID" ] || { echo "创建 D1 失败，请手动运行 wrangler d1 create $DB_NAME"; exit 1; }
set_toml "YOUR_D1_DATABASE_ID" "$DB_ID"
echo "D1: $DB_NAME = $DB_ID"

step "创建 Vectorize 索引"
if ! npx --yes wrangler vectorize list --json 2>/dev/null | grep -q "\"$VECTOR_INDEX\""; then
  npx --yes wrangler vectorize create "$VECTOR_INDEX" --dimensions="$VECTOR_DIMENSIONS" --metric=cosine
fi

step "应用数据库迁移"
npx --yes wrangler d1 migrations apply "$DB_NAME" --remote

step "创建 Pages 项目"
npx --yes wrangler pages project create "$PROJECT" --production-branch main || true

step "写入密钥"
DEEPSEEK="$(ask_secret "DEEPSEEK_API_KEY（回车跳过）")"
[ -n "$DEEPSEEK" ] && printf "%s" "$DEEPSEEK" | npx --yes wrangler pages secret put DEEPSEEK_API_KEY --project-name "$PROJECT"

PROMPT="$(ask "DEFAULT_SYSTEM_PROMPT" "你是一个简洁、可靠的个人 AI 助理。")"
printf "%s" "$PROMPT" | npx --yes wrangler pages secret put DEFAULT_SYSTEM_PROMPT --project-name "$PROJECT"

CRON_KEY="$(openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | xxd -p -c 48)"
printf "%s" "$CRON_KEY" | npx --yes wrangler pages secret put CRON_KEY --project-name "$PROJECT"
STATUS_KEY="$(openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | xxd -p -c 48)"
printf "%s" "$STATUS_KEY" | npx --yes wrangler pages secret put STATUS_KEY --project-name "$PROJECT"
printf "%s" "$TOKEN" | npx --yes wrangler pages secret put CLOUDFLARE_API_TOKEN --project-name "$PROJECT"

GITHUB="$(ask_secret "GITHUB_TOKEN（可选，回车跳过）")"
[ -n "$GITHUB" ] && printf "%s" "$GITHUB" | npx --yes wrangler pages secret put GITHUB_TOKEN --project-name "$PROJECT"
BRIDGE="$(ask_secret "LOCAL_TOOLS_CONTROL_TOKEN（可选，回车跳过）")"
[ -n "$BRIDGE" ] && printf "%s" "$BRIDGE" | npx --yes wrangler pages secret put LOCAL_TOOLS_CONTROL_TOKEN --project-name "$PROJECT"

step "部署到 Cloudflare Pages"
npx --yes wrangler pages deploy . --project-name "$PROJECT" --branch main

printf "\n完成。打开 Cloudflare Dashboard → Workers & Pages → %s 查看访问地址。\n" "$PROJECT"
printf "CRON_KEY / STATUS_KEY 已随机生成，可用 wrangler pages secret list --project-name %s 管理。\n" "$PROJECT"
