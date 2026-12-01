# 洛曦 LUX

一个可自托管的个人 AI 助理。跑在 Cloudflare Pages + Functions 上，带长期记忆、语音、图像、工具调用，能操作你自己的电脑和服务器。

> 仓库里的域名、IP、账号 ID 都是占位符（`lux.example.com`、`192.168.1.x`、`YOUR_*`），部署前替换成你自己的。

## 功能

- 文字 / 语音对话，流式输出，多会话管理
- 语音生成、语音转写、图像生成、视频生成
- 长期记忆（Vectorize 向量检索 + D1）
- 工具调用：GitHub、Cloudflare、网页抓取、部署静态站点
- 设备控制：通过本地桥接在 Windows / Linux 上执行命令、读写文件
- 微信通道（通过 OpenClaw 网关）
- 定时任务：每 5 分钟巡检、每天 0 点自由时间、邮件提醒
- 状态面板：`/api/status` 输出设备、模型、用量、自检结果

## 架构

```
浏览器 / PWA
   │
Cloudflare Pages（index.html + static/）
   │  /api/*
Cloudflare Functions（functions/api/*）
   ├─ DeepSeek / SiliconFlow（模型）
   ├─ D1（会话、记忆、用量、cron 状态）
   ├─ Vectorize（长期记忆）
   ├─ Workers AI（备用模型）
   └─ 本地桥接 pc.example.com（HTTPS，Bearer Token）
          ├─ Windows 桥：命令、文件、桌面
          └─ Linux 桥：命令、文件（local-bridge/，systemd，root）
cron-worker（Cloudflare Worker，每 5 分钟 / 每天 0 点触发）
```

## 部署

### 1. 准备

```bash
npm i -g wrangler
wrangler login
```

### 2. 创建 D1 / Vectorize

```bash
wrangler d1 create flx-lux-db
wrangler d1 create mail
wrangler vectorize create flx-lux-memory-v1 --dimensions=1024 --metric=cosine
```

把返回的 `database_id` 填进 `wrangler.toml`，再执行迁移：

```bash
wrangler d1 migrations apply flx-lux-db --remote
```

### 3. 配置密钥

```bash
wrangler pages secret put DEEPSEEK_API_KEY --project-name flx-lux
wrangler pages secret put DEFAULT_SYSTEM_PROMPT --project-name flx-lux
wrangler pages secret put GITHUB_TOKEN --project-name flx-lux
wrangler pages secret put CLOUDFLARE_API_TOKEN --project-name flx-lux
wrangler pages secret put LOCAL_TOOLS_CONTROL_TOKEN --project-name flx-lux
wrangler pages secret put CRON_KEY --project-name flx-lux
wrangler pages secret put STATUS_KEY --project-name flx-lux
```

| 变量 | 必填 | 说明 |
|---|---|---|
| `DEEPSEEK_API_KEY` | 是 | DeepSeek 密钥，主力模型 |
| `DEFAULT_SYSTEM_PROMPT` | 是 | 助理人设与规则 |
| `GITHUB_TOKEN` | 否 | GitHub 工具调用，建议 fine-grained 只给需要的仓库 |
| `CLOUDFLARE_API_TOKEN` | 否 | Cloudflare 工具调用与部署列表 |
| `LOCAL_TOOLS_CONTROL_TOKEN` | 是（用设备控制时） | 桥接令牌，泄漏等于设备被接管 |
| `CRON_KEY` | 是 | 定时任务调用 `/api/cron`、`/api/night` 的校验头 `X-Cron-Key` |
| `STATUS_KEY` | 否 | 状态面板 `/api/status` 的私有数据解锁密钥 |
| `CLOUDFLARE_ACCOUNT_ID` | 是 | 写在 `wrangler.toml` 的 `[vars]` |

绑定：`DB`、`MAIL_DB`（D1）、`VECTORIZE`、`AI`，都在 `wrangler.toml` 里。

### 4. 部署

```bash
wrangler pages deploy . --project-name flx-lux --branch main
```

`cron-worker/` 是单独的 Worker，用来定时打 `/api/cron` 和 `/api/night`：

```bash
cd cron-worker
wrangler deploy
```

### 5. 本地桥接

`local-bridge/` 是 Linux 侧文件与终端桥，监听局域网 HTTPS，网页端确认后执行命令。

```bash
sudo ./local-bridge/setup-control-token.sh   # 生成并写入令牌
sudo ./local-bridge/setup-lan-certificate.sh # 生成本地证书
sudo cp local-bridge/lux-local-bridge.service /etc/systemd/system/
sudo systemctl enable --now lux-local-bridge
```

Windows 侧桥接（`/health`、`/control`、`/tools`、`/download` 四个接口，Bearer Token 鉴权）不在本仓库内，按同样接口自行实现即可。

> 安全提醒：桥接会以 root 身份执行命令。务必只监听局域网、使用 TLS、定期轮换令牌，不要把令牌写进前端。

## 目录

```
index.html            主界面
static/               前端脚本、样式、图标
functions/api/        Pages Functions 接口
functions/_shared/    提示词、鉴权、请求处理
migrations/           D1 结构
cron-worker/          定时触发 Worker
local-bridge/         Linux 桥接与安装脚本
```

## License

MIT
