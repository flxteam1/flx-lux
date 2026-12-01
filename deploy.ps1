# 洛曦 LUX 一键部署（Windows PowerShell）
# 用法：powershell -ExecutionPolicy Bypass -File .\deploy.ps1
# 需要：Node.js 18+、Cloudflare 账号、一个 DeepSeek（或任意 OpenAI 兼容）API Key

$ErrorActionPreference = "Stop"
$Project = "flx-lux"
$DbName = "flx-lux-db"
$VectorIndex = "flx-lux-memory-v1"
$VectorDimensions = "1024"

function Write-Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Ask-Value($label, $default = "") {
    if ($default) { $value = Read-Host "$label [$default]" } else { $value = Read-Host $label }
    if (-not $value) { return $default }
    return $value
}
function Ask-Secret($label) {
    $secure = Read-Host $label -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Set-TomlValue($file, $placeholder, $value) {
    $content = Get-Content $file -Raw
    $content = $content.Replace($placeholder, $value)
    Set-Content -Path $file -Value $content -NoNewline
}
function Parse-JsonArray($text) {
    $start = $text.IndexOf("[")
    if ($start -lt 0) { return @() }
    try { return ($text.Substring($start) | ConvertFrom-Json) } catch { return @() }
}

Write-Step "检查环境"
node --version | Out-Host
npx --yes wrangler --version | Out-Host

Write-Step "Cloudflare 凭据"
$token = $env:CLOUDFLARE_API_TOKEN
if (-not $token) { $token = Ask-Secret "CLOUDFLARE_API_TOKEN（在 dash.cloudflare.com/profile/api-tokens 创建）" }
if (-not $token) { throw "缺少 CLOUDFLARE_API_TOKEN" }
$env:CLOUDFLARE_API_TOKEN = $token

$account = $env:CLOUDFLARE_ACCOUNT_ID
if (-not $account) { $account = Ask-Value "CLOUDFLARE_ACCOUNT_ID（dash 右侧栏可复制）" }
if (-not $account) { throw "缺少 CLOUDFLARE_ACCOUNT_ID" }
$env:CLOUDFLARE_ACCOUNT_ID = $account
Set-TomlValue "wrangler.toml" "YOUR_CLOUDFLARE_ACCOUNT_ID" $account

Write-Step "创建 D1 数据库"
$dbs = Parse-JsonArray (npx --yes wrangler d1 list --json 2>$null | Out-String)
$db = $dbs | Where-Object { $_.name -eq $DbName } | Select-Object -First 1
if (-not $db) {
    npx --yes wrangler d1 create $DbName | Out-Host
    $dbs = Parse-JsonArray (npx --yes wrangler d1 list --json 2>$null | Out-String)
    $db = $dbs | Where-Object { $_.name -eq $DbName } | Select-Object -First 1
}
if (-not $db) { throw "创建 D1 失败，请手动运行 wrangler d1 create $DbName" }
Set-TomlValue "wrangler.toml" "YOUR_D1_DATABASE_ID" $db.uuid
Write-Host "D1: $($db.name) = $($db.uuid)"

Write-Step "创建 Vectorize 索引"
$indexes = Parse-JsonArray (npx --yes wrangler vectorize list --json 2>$null | Out-String)
$index = $indexes | Where-Object { $_.name -eq $VectorIndex } | Select-Object -First 1
if (-not $index) {
    npx --yes wrangler vectorize create $VectorIndex --dimensions=$VectorDimensions --metric=cosine | Out-Host
}

Write-Step "应用数据库迁移"
npx --yes wrangler d1 migrations apply $DbName --remote | Out-Host

Write-Step "创建 Pages 项目"
npx --yes wrangler pages project create $Project --production-branch main 2>$null | Out-Host

Write-Step "写入密钥"
$deepseek = Ask-Secret "DEEPSEEK_API_KEY（直接回车跳过，稍后可用 wrangler pages secret put 补）"
if ($deepseek) { $deepseek | npx --yes wrangler pages secret put DEEPSEEK_API_KEY --project-name $Project | Out-Host }

$prompt = Ask-Value "DEFAULT_SYSTEM_PROMPT（人设提示词，直接回车用默认）" "你是一个简洁、可靠的个人 AI 助理。"
$prompt | npx --yes wrangler pages secret put DEFAULT_SYSTEM_PROMPT --project-name $Project | Out-Host

$cronKey = -join ((1..48) | ForEach-Object { "{0:x}" -f (Get-Random -Maximum 16) })
$cronKey | npx --yes wrangler pages secret put CRON_KEY --project-name $Project | Out-Host
$statusKey = -join ((1..48) | ForEach-Object { "{0:x}" -f (Get-Random -Maximum 16) })
$statusKey | npx --yes wrangler pages secret put STATUS_KEY --project-name $Project | Out-Host
$token | npx --yes wrangler pages secret put CLOUDFLARE_API_TOKEN --project-name $Project | Out-Host

$github = Ask-Secret "GITHUB_TOKEN（可选，回车跳过）"
if ($github) { $github | npx --yes wrangler pages secret put GITHUB_TOKEN --project-name $Project | Out-Host }
$bridge = Ask-Secret "LOCAL_TOOLS_CONTROL_TOKEN（可选，用本地设备控制时填，回车跳过）"
if ($bridge) { $bridge | npx --yes wrangler pages secret put LOCAL_TOOLS_CONTROL_TOKEN --project-name $Project | Out-Host }

Write-Step "部署到 Cloudflare Pages"
npx --yes wrangler pages deploy . --project-name $Project --branch main | Out-Host

Write-Host "`n完成。打开 Cloudflare Dashboard → Workers & Pages → $Project 查看访问地址。" -ForegroundColor Green
Write-Host "CRON_KEY / STATUS_KEY 已随机生成，需要时用 wrangler pages secret list --project-name $Project 管理。" -ForegroundColor Yellow
