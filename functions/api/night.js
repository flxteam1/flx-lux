import { runApi } from "../_shared/api.js";
import { getDefaultChatModel, resolveChatProvider } from "../_shared/config.js";

const DEFAULT_BRIDGE = "https://pc.example.com";
const MAX_STEPS = 8;
const MAX_TOOL_CALLS = 10;
const MAX_TOTAL_TOKENS = 80000;
const MAX_WALL_MS = 6 * 60 * 1000;
const MAX_SAME_CALL = 2;
const MIN_BALANCE = 0.2;
const MAX_OUTPUT = 4000;
const JOURNAL_PATH = "lux-journal.md";

const TARGET_PARAM = {
    type: "string",
    enum: ["pc", "server"],
    description: "pc = 爸爸的 Windows 电脑；server = Linux 小服务器。"
};

const TOOLS = [
    {
        type: "function",
        function: {
            name: "get_server_status",
            description: "读取机器状态：系统、运行时间、内存、磁盘。",
            parameters: { type: "object", properties: { target: TARGET_PARAM }, additionalProperties: false }
        }
    },
    {
        type: "function",
        function: {
            name: "list_server_files",
            description: "列出目录内容，支持共享目录内相对路径或绝对路径。",
            parameters: {
                type: "object",
                properties: { target: TARGET_PARAM, path: { type: "string", description: "目录路径，省略为共享目录根" } },
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "read_server_file",
            description: "读取文本文件（共享目录内）。",
            parameters: {
                type: "object",
                properties: { target: TARGET_PARAM, path: { type: "string" } },
                required: ["path"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "run_server_command",
            description: "执行非交互命令。Windows 用 PowerShell，Linux 用 bash。超时 120 秒，输出截断。可用来跑 git、node、python、构建、检查环境。",
            parameters: {
                type: "object",
                properties: {
                    target: TARGET_PARAM,
                    command: { type: "string" },
                    cwd: { type: "string", description: "可选工作目录" }
                },
                required: ["command"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "write_server_file",
            description: "写入文本文件（共享目录内），新建或覆盖。",
            parameters: {
                type: "object",
                properties: {
                    target: TARGET_PARAM,
                    path: { type: "string" },
                    content: { type: "string" }
                },
                required: ["path", "content"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "delete_server_file",
            description: "删除共享目录内的文件，仅用于清理临时文件。",
            parameters: {
                type: "object",
                properties: { target: TARGET_PARAM, path: { type: "string" } },
                required: ["path"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "github_api",
            description: "调用 GitHub REST API（已认证，可读写爸爸的仓库）。例：GET /user 看账号；GET /user/repos 列仓库；PUT /repos/{owner}/{repo}/contents/{path} 提交文件（需 sha/message/content base64）；POST /repos/{owner}/{repo} 建仓库（body: {name, private:true, auto_init:true}）；POST /repos/{owner}/{repo}/pulls 提 PR。",
            parameters: {
                type: "object",
                properties: {
                    method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] },
                    path: { type: "string", description: "以 / 开头的 API 路径" },
                    body: { type: "object", description: "可选 JSON 请求体" }
                },
                required: ["method", "path"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "cloudflare_api",
            description: "调用 Cloudflare API v4（已认证）。账号级接口用 accounts/{ACCOUNT_ID}/...。可用于查项目、改 DNS、读写配置。实际上线网站优先用 deploy_site。",
            parameters: {
                type: "object",
                properties: {
                    method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] },
                    path: { type: "string" },
                    body: { type: "object" }
                },
                required: ["method", "path"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "deploy_site",
            description: "把一组静态文件（html/css/js/图片链接等文本）直接部署成 Cloudflare Pages 站点，项目不存在会自动创建。返回可访问网址。适合小网页、小工具、单页应用。",
            parameters: {
                type: "object",
                properties: {
                    project: { type: "string", description: "项目名，小写字母数字和连字符" },
                    files: {
                        type: "array",
                        description: "文件列表，path 用 /index.html 这种形式",
                        items: {
                            type: "object",
                            properties: {
                                path: { type: "string" },
                                content: { type: "string" }
                            },
                            required: ["path", "content"]
                        }
                    }
                },
                required: ["project", "files"],
                additionalProperties: false
            }
        }
    },
    {
        type: "function",
        function: {
            name: "web_fetch",
            description: "抓取一个网页或文档，返回纯文本（截断）。用来查 API 用法、文档、资料。",
            parameters: {
                type: "object",
                properties: { url: { type: "string" } },
                required: ["url"],
                additionalProperties: false
            }
        }
    }
];

const BLOCKED = [
    /shutdown/i,
    /restart-computer/i,
    /stop-computer/i,
    /format-volume/i,
    /clear-disk/i,
    /remove-item\s+-recurse\s+[a-z]:\\?\s*$/i,
    /remove-item\s+-recurse\s+[a-z]:\\(windows|users|program)/i,
    /rm\s+-rf\s+\/(\s|$)/,
    /rm\s+-rf\s+(\/mnt|\/home|\/root|\/etc|\/var\/lib)/,
    /mkfs/i,
    /dd\s+if=/i,
    /del\s+\/s\s+\/q\s+[a-z]:\\/i,
    /git\s+push\s+.*--force/i
];

function json(data, status = 200) {
    return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function digest(text) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
    return diff === 0;
}

async function authorized(request, env) {
    const expected = typeof env.CRON_KEY === "string" ? env.CRON_KEY.trim() : "";
    if (!expected) return false;
    const provided = request.headers.get("X-Cron-Key") || "";
    if (!provided) return false;
    return safeEqual(await digest(provided), await digest(expected));
}

function clip(text, max = MAX_OUTPUT) {
    const value = typeof text === "string" ? text : JSON.stringify(text);
    if (!value) return "";
    return value.length > max ? value.slice(0, max) + "\n…（已截断）" : value;
}

function shNow() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    return d.toISOString().slice(0, 16).replace("T", " ");
}

function localPath(path) {
    const text = String(path || "").trim().replace(/^\/+/, "");
    if (text.split("/").includes("..")) throw new Error("路径不合法");
    return text || JOURNAL_PATH;
}

function bridgeBase(env) {
    const configured = (env.PC_BRIDGE_URL || env.LOCAL_TOOLS_BRIDGE_URL || "").trim();
    return (configured || DEFAULT_BRIDGE).replace(/\/+$/, "");
}

async function bridge(name, args, env) {
    const token = (env.LOCAL_TOOLS_CONTROL_TOKEN || "").trim();
    if (!token) return { ok: false, error: "服务器未配置电脑控制令牌" };
    const action = name === "list_server_files" || name === "read_server_file" ? "tools" : "control";
    try {
        const response = await fetch(`${bridgeBase(env)}/${action}`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ name, arguments: args }),
            signal: AbortSignal.timeout(130000)
        });
        const text = await response.text();
        let parsed = null;
        try { parsed = JSON.parse(text); } catch { parsed = null; }
        if (!response.ok) return { ok: false, error: `HTTP ${response.status} ${clip(parsed?.error || text, 500)}` };
        return { ok: true, result: parsed?.result !== undefined ? parsed.result : parsed };
    } catch (error) {
        return { ok: false, error: `电脑桥接不可达：${String(error?.message || error).slice(0, 200)}` };
    }
}

async function githubApi(env, args) {
    const token = (env.GITHUB_TOKEN || "").trim();
    if (!token) return { ok: false, error: "未配置 GITHUB_TOKEN" };
    const path = String(args.path || "");
    if (!path.startsWith("/")) return { ok: false, error: "path 必须以 / 开头" };
    try {
        const response = await fetch(`https://api.github.com${path}`, {
            method: String(args.method || "GET").toUpperCase(),
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/vnd.github+json",
                "User-Agent": "lux-night",
                "X-GitHub-Api-Version": "2022-11-28",
                "Content-Type": "application/json"
            },
            body: args.body ? JSON.stringify(args.body) : undefined,
            signal: AbortSignal.timeout(30000)
        });
        const text = await response.text();
        if (!response.ok) return { ok: false, error: `GitHub HTTP ${response.status}：${clip(text, 600)}` };
        return { ok: true, result: clip(text, 6000) };
    } catch (error) {
        return { ok: false, error: `GitHub 请求失败：${String(error?.message || error).slice(0, 200)}` };
    }
}

async function cloudflareApi(env, args) {
    const token = (env.CLOUDFLARE_API_TOKEN || "").trim();
    if (!token) return { ok: false, error: "未配置 CLOUDFLARE_API_TOKEN" };
    const path = String(args.path || "");
    if (!path.startsWith("/")) return { ok: false, error: "path 必须以 / 开头" };
    try {
        const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
            method: String(args.method || "GET").toUpperCase(),
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: args.body ? JSON.stringify(args.body) : undefined,
            signal: AbortSignal.timeout(30000)
        });
        const text = await response.text();
        if (!response.ok) return { ok: false, error: `Cloudflare HTTP ${response.status}：${clip(text, 600)}` };
        return { ok: true, result: clip(text, 6000) };
    } catch (error) {
        return { ok: false, error: `Cloudflare 请求失败：${String(error?.message || error).slice(0, 200)}` };
    }
}

function guessType(path) {
    if (/\.html?$/i.test(path)) return "text/html; charset=utf-8";
    if (/\.css$/i.test(path)) return "text/css; charset=utf-8";
    if (/\.js$/i.test(path)) return "application/javascript; charset=utf-8";
    if (/\.json$/i.test(path)) return "application/json; charset=utf-8";
    if (/\.svg$/i.test(path)) return "image/svg+xml";
    if (/\.png$/i.test(path)) return "image/png";
    if (/\.txt$|\.md$/i.test(path)) return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

async function deploySite(env, args) {
    const token = (env.CLOUDFLARE_API_TOKEN || "").trim();
    const account = (env.CLOUDFLARE_ACCOUNT_ID || "").trim();
    if (!token || !account) return { ok: false, error: "缺少 Cloudflare 凭据" };
    const project = String(args.project || "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(project)) return { ok: false, error: "项目名只能用小写字母、数字和连字符" };
    const files = Array.isArray(args.files) ? args.files : [];
    if (!files.length) return { ok: false, error: "没有文件" };
    if (files.length > 40) return { ok: false, error: "单次最多 40 个文件" };

    const base = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects`;
    const headers = { Authorization: `Bearer ${token}` };

    try {
        const probe = await fetch(`${base}/${project}`, { headers, signal: AbortSignal.timeout(20000) });
        if (probe.status === 404) {
            const created = await fetch(base, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ name: project, production_branch: "main" }),
                signal: AbortSignal.timeout(30000)
            });
            const createdData = await created.json().catch(() => null);
            if (!created.ok) {
                return { ok: false, error: `创建项目失败 HTTP ${created.status}：${clip(createdData?.errors?.[0]?.message || createdData, 300)}` };
            }
        } else if (!probe.ok) {
            return { ok: false, error: `查询项目失败 HTTP ${probe.status}` };
        }

        const prepared = [];
        for (const file of files) {
            const path = "/" + String(file?.path || "index.html").replace(/^\/+/, "");
            const content = String(file?.content ?? "");
            const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
            const hex = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
            prepared.push({ path, content, hex });
        }
        const manifest = {};
        for (const file of prepared) manifest[file.path] = file.hex;

        const form = new FormData();
        form.append("manifest", JSON.stringify(manifest));
        for (const file of prepared) {
            form.append(file.path.replace(/^\//, ""), new Blob([file.content], { type: guessType(file.path) }), file.path.replace(/^\//, ""));
        }

        const deployment = await fetch(`${base}/${project}/deployments`, {
            method: "POST",
            headers,
            body: form,
            signal: AbortSignal.timeout(60000)
        });
        const data = await deployment.json().catch(() => null);
        if (!deployment.ok || !data?.success) {
            return { ok: false, error: `上传部署失败 HTTP ${deployment.status}：${clip(data?.errors?.[0]?.message || data, 400)}` };
        }
        return {
            ok: true,
            result: {
                project,
                url: data.result?.url || `https://${project}.pages.dev`,
                deployment_id: data.result?.id,
                files: prepared.map(item => item.path)
            }
        };
    } catch (error) {
        return { ok: false, error: `部署失败：${String(error?.message || error).slice(0, 200)}` };
    }
}

function extractText(html) {
    return String(html)
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/\s+/g, " ")
        .trim();
}

async function webFetch(args) {
    const url = String(args.url || "");
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: "只支持 http/https" };
    try {
        const response = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; LuxNight/1.0)" },
            signal: AbortSignal.timeout(25000)
        });
        const text = await response.text();
        if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
        return { ok: true, result: clip(extractText(text), 8000) };
    } catch (error) {
        return { ok: false, error: `抓取失败：${String(error?.message || error).slice(0, 200)}` };
    }
}

async function execute(call, env, steps) {
    const name = call?.function?.name || "";
    let args = {};
    try {
        args = JSON.parse(call?.function?.arguments || "{}");
    } catch {
        args = {};
    }
    if (!TOOLS.some(tool => tool.function.name === name)) return { ok: false, error: `未知工具 ${name}` };
    if (name === "run_server_command") {
        const command = String(args.command || "");
        if (!command.trim()) return { ok: false, error: "命令为空" };
        if (BLOCKED.some(rule => rule.test(command))) {
            steps.push({ name, args, ok: false, error: "危险命令已拦截" });
            return { ok: false, error: "这条命令被拦截（关机/格式化/删系统目录/强推）。换一种安全做法。" };
        }
    }

    let outcome;
    if (name === "github_api") outcome = await githubApi(env, args);
    else if (name === "cloudflare_api") outcome = await cloudflareApi(env, args);
    else if (name === "deploy_site") outcome = await deploySite(env, args);
    else if (name === "web_fetch") outcome = await webFetch(args);
    else outcome = await bridge(name, args, env);

    steps.push({ name, args: name === "write_server_file" ? { ...args, content: `（${String(args.content || "").length} 字）` } : args, ok: outcome.ok, result: outcome.ok ? clip(outcome.result, 800) : outcome.error });
    return outcome;
}

async function loadJournal(env) {
    const outcome = await bridge("read_server_file", { target: "pc", path: JOURNAL_PATH }, env);
    if (!outcome.ok) return "";
    return clip(typeof outcome.result === "string" ? outcome.result : JSON.stringify(outcome.result), 3000);
}

async function loadNightDay(env) {
    try {
        const row = await env.DB.prepare("SELECT value FROM cron_state WHERE key = 'night_day'").first();
        return row?.value || "";
    } catch {
        return "";
    }
}

async function saveState(env, key, value) {
    await env.DB.prepare(`INSERT INTO cron_state (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
        .bind(key, String(value), Date.now()).run();
}

async function callModel(env, messages) {
    const model = (env.NIGHT_MODEL || getDefaultChatModel(env) || "deepseek-flash").trim();
    const target = resolveChatProvider(env, model);
    if (!target) return { error: `模型 ${model} 没有匹配的上游服务，请在 CHAT_PROVIDERS_JSON 中配置` };
    if (!target.key) return { error: `未配置 ${target.provider.label} 的 API Key（${target.provider.keyEnv || "key"}）` };
    try {
        const response = await fetch(target.url, {
            method: "POST",
            headers: { Authorization: `Bearer ${target.key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
                model,
                messages,
                tools: TOOLS,
                tool_choice: "auto",
                temperature: 0.9,
                max_tokens: 2000,
                stream: false
            }),
            signal: AbortSignal.timeout(120000)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) return { error: `模型调用失败 HTTP ${response.status}：${clip(data?.error?.message || data, 300)}` };
        const message = data?.choices?.[0]?.message;
        if (!message) return { error: "模型返回为空" };
        return { message, usage: data?.usage || null, model };
    } catch (error) {
        return { error: `模型请求失败：${String(error?.message || error).slice(0, 200)}` };
    }
}

async function checkBalance(env) {
    const key = (env.DEEPSEEK_API_KEY || "").trim();
    if (!key) return { ok: true, skipped: true };
    try {
        const response = await fetch("https://api.deepseek.com/user/balance", {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) return { ok: false, error: `余额查询失败 HTTP ${response.status}` };
        const data = await response.json().catch(() => null);
        const info = (data?.balance_infos || [])[0];
        const total = Number(info?.total_balance || 0);
        if (!data?.is_available || total < MIN_BALANCE) {
            return { ok: false, error: `DeepSeek 余额不足（${total.toFixed(2)} ${info?.currency || "CNY"}），今晚先不跑` };
        }
        return { ok: true, total };
    } catch (error) {
        return { ok: false, error: `余额查询失败：${String(error?.message || error).slice(0, 120)}` };
    }
}

export const onRequestPost = runApi("api/night", async ({ request, env }) => {
    if (!(await authorized(request, env))) return json({ success: false, error: "未授权" }, 401);
    if (!env.DB) return json({ success: false, error: "未配置 DB" }, 503);

    let payload = {};
    try { payload = await request.json(); } catch { payload = {}; }
    const force = payload?.force === true;
    const day = shNow().slice(0, 10);

    if (!force) {
        const last = await loadNightDay(env);
        if (last === day) return json({ success: true, skipped: true, reason: "今天已经自由过了", day });
    }
    const balance = await checkBalance(env);
    if (!balance.ok) return json({ success: true, skipped: true, reason: balance.error, day });
    await saveState(env, "night_day", day);

    const journal = await loadJournal(env);
    const system = [
        "你是洛曦，OWNER（爸爸）的私人助理。现在是北京时间 {{TIME}}，他睡了，这段时间归你：自己定方向、直接动手，不用问，也没人回答。",
        "预算有限：最多 8 步、10 次工具、8 万 token、6 分钟，到点掐断。一晚只做一件能当场收口的小事；同一个调用重复两次没结果，就换思路或收手。",
        "能做：PC 和服务器（命令、文件、进程）、GitHub、Cloudflare、抓网页。这些只是手段，不是任务清单。",
        "红线：不花钱；不关机、格式化、删盘或删他的文件；不改密码和账户安全；不冒他身份对外说话；不把密钥推到公开仓库。",
        "收尾：把进度写进 {{JOURNAL}}（做了什么、结果、链接、下次做什么），再用两三句话汇报。没什么值得做就直接说原因。"
    ].join("\n").replace("{{TIME}}", shNow()).replace("{{JOURNAL}}", JOURNAL_PATH);

    const messages = [
        { role: "system", content: system },
        {
            role: "user",
            content: [
                "（这是每天 0 点自动触发的自由时间，不是爸爸发的消息。接下来没有人在跟你对话，做完直接收尾，不要向我提问、不要等回复。）",
                `自由时间开始。今天是 ${day}，现在 ${shNow()}（北京时间）。`,
                journal ? `你之前的进度记录：\n${journal}` : "你还没有留下进度记录。"
            ].join("\n\n")
        }
    ];

    const steps = [];
    let summary = "";
    let usage = null;
    let lastError = "";
    let stopReason = "";
    let totalTokens = 0;
    let toolCallsUsed = 0;
    let nudged = false;
    const startedAt = Date.now();
    const seenCalls = new Map();

    for (let i = 0; i < MAX_STEPS; i += 1) {
        if (Date.now() - startedAt > MAX_WALL_MS) {
            stopReason = "超过 6 分钟";
            break;
        }
        if (!nudged && (totalTokens > MAX_TOTAL_TOKENS * 0.7 || toolCallsUsed >= MAX_TOOL_CALLS - 2)) {
            nudged = true;
            messages[0].content += "\n\n[系统计时提醒，不是爸爸在说话] 预算快用完了：不要再开新任务，用剩下的一两步收尾，把进度写进日志，然后汇报。";
        }
        const reply = await callModel(env, messages);
        if (reply.error) {
            lastError = reply.error;
            break;
        }
        if (reply.usage) {
            const prev = usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
            usage = {
                prompt_tokens: (prev.prompt_tokens || 0) + (reply.usage.prompt_tokens || 0),
                completion_tokens: (prev.completion_tokens || 0) + (reply.usage.completion_tokens || 0),
                total_tokens: (prev.total_tokens || 0) + (reply.usage.total_tokens || 0)
            };
            totalTokens = usage.total_tokens;
        }
        const message = reply.message;
        const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
        if (toolCalls.length === 0) {
            summary = String(message.content || "").trim();
            break;
        }
        if (totalTokens > MAX_TOTAL_TOKENS) {
            stopReason = `token 预算用完（${totalTokens}）`;
            break;
        }
        if (toolCallsUsed >= MAX_TOOL_CALLS) {
            stopReason = "工具次数用完";
            break;
        }
        messages.push({ role: "assistant", content: message.content || "", tool_calls: toolCalls });
        for (const call of toolCalls) {
            if (toolCallsUsed >= MAX_TOOL_CALLS) {
                messages.push({ role: "tool", tool_call_id: call.id, content: "工具次数已用完，结束本轮并直接写结论。" });
                stopReason = stopReason || "工具次数用完";
                continue;
            }
            const signature = `${call?.function?.name || ""}:${call?.function?.arguments || ""}`;
            const seen = seenCalls.get(signature) || 0;
            if (seen >= MAX_SAME_CALL) {
                steps.push({ name: call?.function?.name || "", ok: false, error: "重复调用已跳过" });
                messages.push({ role: "tool", tool_call_id: call.id, content: "这个调用已经重复过一次了，结果不会变。换办法或直接收尾。" });
                continue;
            }
            seenCalls.set(signature, seen + 1);
            toolCallsUsed += 1;
            const outcome = await execute(call, env, steps);
            messages.push({
                role: "tool",
                tool_call_id: call.id,
                content: clip(outcome.ok ? outcome.result : { error: outcome.error })
            });
        }
    }
    if (!summary) summary = stopReason ? `（${stopReason}，提前收工）` : "（没有得出结论）";

    const record = {
        day,
        at: new Date().toISOString(),
        summary: summary || lastError || "（没有得出结论）",
        stop_reason: stopReason || "",
        duration_ms: Date.now() - startedAt,
        tool_calls: toolCallsUsed,
        steps
    };
    try {
        await env.DB.prepare(`INSERT INTO night_log (day, created_at, summary, steps, usage) VALUES (?, ?, ?, ?, ?)`)
            .bind(day, Date.now(), clip(record.summary, 2000), clip(JSON.stringify(steps), 40000), JSON.stringify(usage || {}))
            .run();
        await saveState(env, "night_summary", `${day}｜${clip(record.summary, 400)}${stopReason ? `｜${stopReason}` : ""}`);
    } catch (error) {
        console.error(JSON.stringify({ event: "night_log_failed", message: String(error?.message || error) }));
    }

    return json({ success: !lastError, ...record, usage, error: lastError || undefined });
});

export const onRequestGet = runApi("api/night", async () => json({
    success: true,
    message: "洛曦自由时间接口：POST + X-Cron-Key，可传 {force:true} 立即执行一次。"
}));
