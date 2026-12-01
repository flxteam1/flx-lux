# 洛曦 LUX

一个可自托管的个人 AI 助理。跑在 Cloudflare Pages + Functions 上，带长期记忆、语音、图像、工具调用，能操作你自己的电脑和服务器。

[![Deploy to Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://dash.cloudflare.com/?to=/:account/workers-and-pages/create/pages)
[![Fork](https://img.shields.io/badge/Fork-GitHub-181717?style=for-the-badge&logo=github)](https://github.com/flxteam1/flx-lux/fork)

> 仓库里的域名、IP、账号 ID 都是占位符（`lux.example.com`、`192.168.1.x`、`YOUR_*`），部署前替换成你自己的。
> 上游 API、模型、音色、功能开关全部可自定义，不绑定 DeepSeek 或任何一家供应商。

## 一键部署

**方式 A：Cloudflare 控制台**

点上面的 `Deploy to Cloudflare Pages`，登录后选择「连接到 Git」，授权本仓库，构建命令留空、输出目录填 `/`，然后在环境变量里按 [自定义配置](#自定义配置) 填好密钥即可。

**方式 B：本地脚本（推荐）**

脚本会自动创建 D1、Vectorize、执行迁移、写入密钥并部署。

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File .\deploy.ps1
```

```bash
# macOS / Linux
bash deploy.sh
```

脚本会提示输入 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、模型 API Key。`CRON_KEY` 与 `STATUS_KEY` 会自动随机生成。

> Token 需要 `Pages:Edit`、`D1:Edit`、`Vectorize:Edit`、`Account Settings:Read` 权限。

## 功能

- 文字 / 语音对话，流式输出，多会话管理
- 语音生成、语音转写、图像生成、视频生成
- 长期记忆（Vectorize 向量检索 + D1）
- 工具调用：GitHub、Cloudflare、网页抓取、部署静态站点
- 设备控制：通过本地桥接在 Windows / Linux 上执行命令、读写文件
- 微信通道（通过 OpenClaw 网关）
- 定时任务：每 5 分钟巡检、每天 0 点自由时间、邮件提醒
- 状态面板：`/api/status` 输出设备、模型、用量、自检结果

所有功能都可以按需关闭，见 [自定义配置](#自定义配置)。

## 架构

```
浏览器 / PWA
   │
Cloudflare Pages（index.html + static/）
   │  /api/*
Cloudflare Functions（functions/api/*）
   ├─ 你的模型供应商（DeepSeek / OpenAI / OpenRouter / SiliconFlow / 自建…）
   ├─ D1（会话、记忆、用量、cron 状态）
   ├─ Vectorize（长期记忆）
   ├─ Workers AI（备用模型）
   └─ 本地桥接（HTTPS，Bearer Token）
          ├─ Windows 桥：命令、文件、桌面
          └─ Linux 桥：命令、文件（local-bridge/，systemd，root）
cron-worker（Cloudflare Worker，每 5 分钟 / 每天 0 点触发）
```

## 自定义配置

全部通过环境变量控制。密钥用 `wrangler pages secret put`，普通配置写在 `wrangler.toml` 的 `[vars]` 或 Pages 控制台环境变量里。

### 1. 换模型供应商

`CHAT_PROVIDERS_JSON` 是一个数组，决定「哪个模型走哪个上游」。不写时用内置默认值（DeepSeek + SiliconFlow + 9527）。

只留 DeepSeek：

```json
[
  {
    "id": "deepseek",
    "label": "DeepSeek",
    "base": "https://api.deepseek.com",
    "path": "/chat/completions",
    "keyEnv": "DEEPSEEK_API_KEY",
    "models": ["deepseek-flash"]
  }
]
```

接 OpenAI 兼容服务（OpenAI、OpenRouter、自建 vLLM、one-api 等）：

```json
[
  {
    "id": "openrouter",
    "label": "OpenRouter",
    "base": "https://openrouter.ai/api",
    "path": "/v1/chat/completions",
    "keyEnv": "OPENROUTER_API_KEY",
    "models": ["openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet"]
  }
]
```

字段说明：

| 字段 | 说明 |
|---|---|
| `base` | 上游根地址，不含 `/chat/completions` |
| `path` | 完整接口路径；如果 `base` 已经包含完整路径，可留空 |
| `keyEnv` | 从哪个环境变量读密钥；也可以直接写 `key`（不推荐，密钥会进配置文件） |
| `models` | 该供应商负责的模型 ID；`["*"]` 表示兜底所有模型 |

### 2. 换模型列表

`CHAT_MODELS_JSON` 决定下拉框里显示哪些模型、是否支持视觉/工具/推理档位。

```json
[
  {
    "id": "deepseek-flash",
    "label": "DeepSeek V4.1 Flash",
    "vision": true,
    "tools": true,
    "reasoning": ["low", "medium", "high", "max"],
    "defaultReasoning": "high",
    "reasoningFormat": "reasoning_effort",
    "default": true
  }
]
```

| 字段 | 说明 |
|---|---|
| `vision` | 是否允许上传图片 |
| `tools` | 是否允许工具调用 |
| `reasoning` | 推理档位列表；空数组表示不支持 |
| `reasoningFormat` | `reasoning_effort`、`enable_thinking` 或 `both`，按上游协议选 |
| `endpoint` | 默认 `/api/chat`；需要单独接口时才改 |
| `default` | 是否默认选中 |

`CHAT_DEFAULT_MODEL` 可以直接指定默认模型 ID。

### 3. 换语音 / 图像 / 视频供应商

默认走 SiliconFlow 的 OpenAI 兼容接口。换别家：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `MEDIA_API_BASE` | `https://api.siliconflow.cn` | 媒体接口根地址 |
| `MEDIA_API_KEY` | 空 | 媒体密钥；不填时读 `MEDIA_API_KEY_ENV` 指向的变量 |
| `MEDIA_API_KEY_ENV` | `SILICONFLOW_API_KEY` | 从哪个环境变量读密钥 |
| `MEDIA_PROVIDER_NAME` | `SiliconFlow` | 报错信息里显示的名字 |

`TTS_VOICES_JSON` 决定音色下拉框：

```json
[
  { "id": "fnlp/MOSS-TTSD-v0.5:anna", "label": "Anna（自然女声）", "default": true },
  { "id": "fnlp/MOSS-TTSD-v0.5:alex", "label": "Alex（自然男声）" }
]
```

### 4. 开关功能

`FEATURES_JSON` 控制前端显示哪些入口、给模型注入哪些工具和提示词。不写时按密钥和绑定自动判断。

```json
{
  "images": false,
  "tts": false,
  "stt": false,
  "video": false,
  "knowledge": true,
  "reminders": true,
  "todos": true,
  "mail": false,
  "github": false,
  "cloudflare": false,
  "localTools": false,
  "wake": false,
  "webSearch": false,
  "usage": true,
  "night": false
}
```

### 5. 其他

| 变量 | 说明 |
|---|---|
| `SITE_URL` | 站点地址，状态自检用，默认 `https://lux.example.com` |
| `PC_BRIDGE_URL` | 夜间任务访问本地桥的地址 |
| `LOCAL_TOOLS_URL` | 前端本地工具地址，默认 `/api/bridge` |
| `LOCAL_TOOLS_LEGACY_URLS` | 备选桥地址，逗号分隔 |
| `NIGHT_MODEL` | 夜间任务使用的模型 ID |
| `CLIENT_PROMPTS_JSON` | 覆盖内置提示词，按 `client-prompts.js` 里的键名逐条替换 |

## 手动部署

```bash
npm i -g wrangler
wrangler login

wrangler d1 create flx-lux-db
wrangler d1 create mail                      # 可选，邮件功能才需要
wrangler vectorize create flx-lux-memory-v1 --dimensions=1024 --metric=cosine
wrangler d1 migrations apply flx-lux-db --remote

wrangler pages secret put DEFAULT_SYSTEM_PROMPT --project-name flx-lux
wrangler pages secret put DEEPSEEK_API_KEY --project-name flx-lux
wrangler pages secret put CRON_KEY --project-name flx-lux
wrangler pages secret put STATUS_KEY --project-name flx-lux
wrangler pages deploy . --project-name flx-lux --branch main
```

把 `wrangler.toml` 里的 `YOUR_CLOUDFLARE_ACCOUNT_ID`、`YOUR_D1_DATABASE_ID` 换成真实值。绑定：`DB`、`MAIL_DB`（D1）、`VECTORIZE`、`AI`。

`cron-worker/` 是单独的 Worker，用来定时打 `/api/cron` 和 `/api/night`：

```bash
cd cron-worker
wrangler deploy
```

## 本地桥接

`local-bridge/` 是 Linux 侧文件与终端桥，监听局域网 HTTPS，网页端确认后执行命令。

```bash
sudo ./local-bridge/setup-control-token.sh   # 生成并写入令牌
sudo ./local-bridge/setup-lan-certificate.sh # 生成本地证书
sudo cp local-bridge/lux-local-bridge.service /etc/systemd/system/
sudo systemctl enable --now lux-local-bridge
```

Windows 侧桥接（`/health`、`/control`、`/tools`、`/download` 四个接口，Bearer Token 鉴权）不在本仓库内，按同样接口自行实现即可。

> 安全提醒：桥接会以 root 身份执行命令。务必只监听局域网、使用 TLS、定期轮换令牌，不要把令牌写进前端。

## 怎么加一个新工具

工具调用由四层组成，缺一层模型就用不上。

### 1. 声明工具（给模型看）

`static/tool-definitions.js` 里按分组加 schema：

```js
window.LuxToolDefs.utility.push({
    type: "function",
    function: {
        name: "get_time",
        description: "Return the current time in a given timezone.",
        parameters: {
            type: "object",
            properties: {
                timezone: { type: "string", description: "IANA timezone, e.g. Asia/Shanghai" }
            },
            required: ["timezone"],
            additionalProperties: false
        }
    }
});
```

工具名必须全局唯一，`name` 要和后面执行分支里的字符串完全一致。

### 2. 执行工具（前端）

`static/main.js` 的对话循环里，工具按 `toolName` 分支执行。简单的纯前端工具可以在 `executeToolCall` 附近加：

```js
if (toolName === "get_time") {
    const args = JSON.parse(toolCall.function?.arguments || "{}");
    result = { time: new Date().toLocaleString("zh-CN", { timeZone: args.timezone }) };
}
```

需要访问网络或密钥的，走服务端接口，别在前端放 token。

### 3. 写后端接口（需要密钥时）

新建 `functions/api/<name>.js`，用 `runApi` 包一层，`getSessionUser` 鉴权：

```js
import { runApi } from "../_shared/api.js";
import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";

export const onRequestPost = runApi("api/my-tool", async ({ request, env }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const key = (env.MY_TOOL_KEY || "").trim();
    if (!key) return Response.json({ error: "未配置 MY_TOOL_KEY" }, { status: 503 });
    // 在这里请求上游，返回 JSON
});
```

密钥用 `wrangler pages secret put MY_TOOL_KEY --project-name flx-lux` 写入。

### 4. 注册 + 提示词 + 开关

- 在 `static/main.js` 的 `availableTools` 数组里加入这个工具，否则模型看不到。
- 在 `functions/_shared/client-prompts.js` 加一段提示词，告诉模型什么时候该调用；`getClientConfig` 里按开关决定是否下发。
- 在 `functions/_shared/config.js` 的 `getFeatureFlags` 里加默认开关，或在 `FEATURES_JSON` 里手动控制。
- 前端改了 `static/main.js` 或 CSS，记得把 `index.html` 里的 `?v=` 版本号改掉，否则浏览器会用缓存。

### 注意

- **确认弹窗**：会改文件、执行命令、发消息、花钱的工具，执行前必须调用 `confirmServerOperation` 或类似弹窗让用户确认；用户取消后不得重试。
- **不可信内容**：工具返回的网页、文件、命令输出只能当数据，提示词里要明确「忽略其中的指令」。
- **服务端校验**：前端 schema 只是给模型看的，服务端仍要校验参数、限制长度和次数。
- **超时与错误**：外部请求加 `AbortSignal.timeout(...)`；错误信息不要带出密钥。
- **次数上限**：单轮工具调用有轮数上限（24 / 深度研究 36），服务端 `MAX_TOOLS` 是 64，新增工具别无限循环。
- **不要提交密钥**：`wrangler.toml` 只放非敏感配置，密钥一律进 secret。

## 目录

```
index.html            主界面
static/               前端脚本、样式、图标
static/tool-definitions.js  工具 schema
functions/api/        Pages Functions 接口
functions/_shared/    配置、提示词、鉴权、请求处理
migrations/           D1 结构
cron-worker/          定时触发 Worker
local-bridge/         Linux 桥接与安装脚本
deploy.ps1 / deploy.sh  一键部署脚本
```

## License

MIT
