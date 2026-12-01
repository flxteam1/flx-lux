import { runApi } from "../_shared/api.js";
import { getDefaultChatModel, resolveChatProvider } from "../_shared/config.js";

const DEFAULT_ACCOUNT_ID = "YOUR_CLOUDFLARE_ACCOUNT_ID";
const DEFAULT_SITE_URL = "https://lux.example.com";

function accountIdOf(env) {
    return (env.CLOUDFLARE_ACCOUNT_ID || DEFAULT_ACCOUNT_ID).trim();
}

function siteBase(env) {
    return (env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
}
const CACHE_LIGHT = "status_cache_v3";
const CACHE_DEEP = "status_deep_v1";
const TTL_LIGHT = 45000;
const TTL_DEEP = 60000;

const KEYS = [
    "last_heartbeat_at",
    "heartbeat_info",
    "night_day",
    "night_summary",
    "wake_status",
    "wake_detail",
    "wake_updated",
    "pages_deploy_id",
    "pages_deploy_status",
    "last_alert_at",
    "mail_last_id",
    "github_since",
    "daily_brief_date"
];

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
};

function out(data, status = 200) {
    return Response.json(data, { status, headers: CORS });
}

function parseJson(text) {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function beijingDay(offsetDays = 0) {
    const d = new Date(Date.now() + 8 * 3600 * 1000 - offsetDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
}

function clip(text, max = 300) {
    const value = typeof text === "string" ? text : JSON.stringify(text);
    if (!value) return "";
    return value.length > max ? value.slice(0, max) + "…" : value;
}

function hasKey(env, url) {
    const expected = (env.STATUS_KEY || "").trim();
    if (!expected) return false;
    return (url.searchParams.get("k") || "") === expected;
}

async function readState(env) {
    if (!env.DB) return {};
    const marks = KEYS.map(() => "?").join(",");
    const rows = await env.DB.prepare(`SELECT key, value, updated_at FROM cron_state WHERE key IN (${marks})`)
        .bind(...KEYS)
        .all();
    const map = {};
    for (const row of rows.results || []) {
        map[row.key] = { value: row.value ?? "", updated_at: Number(row.updated_at) || 0 };
    }
    return map;
}

async function bridgeCall(env, name, args, timeout = 10000) {
    const token = (env.LOCAL_TOOLS_CONTROL_TOKEN || "").trim();
    if (!token) return null;
    try {
        const response = await fetch("https://pc.example.com/control", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ name, arguments: args }),
            signal: AbortSignal.timeout(timeout)
        });
        if (!response.ok) return { error: `HTTP ${response.status}` };
        const body = await response.json().catch(() => null);
        return body?.result ?? body;
    } catch (error) {
        return { error: String(error?.message || error).slice(0, 150) };
    }
}

async function checkBridge(env) {
    const started = Date.now();
    try {
        const response = await fetch("https://pc.example.com/health", { signal: AbortSignal.timeout(6000) });
        const body = await response.json().catch(() => null);
        return {
            ok: response.ok && body?.ok === true,
            latency_ms: Date.now() - started,
            tools: Array.isArray(body?.tools) ? body.tools : []
        };
    } catch {
        return { ok: false, latency_ms: Date.now() - started, tools: [] };
    }
}

async function checkBalance(env) {
    const key = (env.DEEPSEEK_API_KEY || "").trim();
    if (!key) return { ok: false, error: "未配置 key" };
    try {
        const response = await fetch("https://api.deepseek.com/user/balance", {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
        const data = await response.json().catch(() => null);
        const info = (data?.balance_infos || [])[0];
        return {
            ok: Boolean(data?.is_available),
            cny: Number(info?.total_balance || 0),
            currency: info?.currency || "CNY"
        };
    } catch (error) {
        return { ok: false, error: String(error?.message || error).slice(0, 120) };
    }
}

async function readUsage(env) {
    if (!env.DB) return null;
    try {
        const today = beijingDay();
        const week = beijingDay(6);
        const [todayRows, weekRow, dailyRows, recentRows] = await Promise.all([
            env.DB.prepare(`SELECT model, COUNT(*) AS calls, SUM(prompt_tokens) AS prompt, SUM(completion_tokens) AS completion
                FROM usage_log WHERE day = ? GROUP BY model ORDER BY calls DESC`).bind(today).all(),
            env.DB.prepare(`SELECT COUNT(*) AS calls, SUM(prompt_tokens) AS prompt, SUM(completion_tokens) AS completion
                FROM usage_log WHERE day >= ?`).bind(week).first(),
            env.DB.prepare(`SELECT day, COUNT(*) AS calls, SUM(prompt_tokens) AS prompt, SUM(completion_tokens) AS completion
                FROM usage_log WHERE day >= ? GROUP BY day ORDER BY day ASC`).bind(week).all(),
            env.DB.prepare(`SELECT day, model, prompt_tokens, completion_tokens, created_at
                FROM usage_log ORDER BY id DESC LIMIT 12`).all()
        ]);
        const models = (todayRows.results || []).map((row) => ({
            model: row.model,
            calls: Number(row.calls) || 0,
            prompt: Number(row.prompt) || 0,
            completion: Number(row.completion) || 0
        }));
        const totals = models.reduce(
            (acc, m) => {
                acc.calls += m.calls;
                acc.prompt += m.prompt;
                acc.completion += m.completion;
                return acc;
            },
            { calls: 0, prompt: 0, completion: 0 }
        );
        return {
            day: today,
            models,
            totals,
            week: {
                calls: Number(weekRow?.calls) || 0,
                prompt: Number(weekRow?.prompt) || 0,
                completion: Number(weekRow?.completion) || 0
            },
            daily: (dailyRows.results || []).map((row) => ({
                day: row.day,
                calls: Number(row.calls) || 0,
                prompt: Number(row.prompt) || 0,
                completion: Number(row.completion) || 0
            })),
            recent: (recentRows.results || []).map((row) => ({
                day: row.day,
                model: row.model,
                prompt: Number(row.prompt_tokens) || 0,
                completion: Number(row.completion_tokens) || 0,
                at: Number(row.created_at) || 0
            }))
        };
    } catch {
        return null;
    }
}

async function readNight(env) {
    if (!env.DB) return [];
    try {
        const rows = await env.DB.prepare(`SELECT day, created_at, substr(summary, 1, 500) AS summary, usage, steps
            FROM night_log ORDER BY created_at DESC LIMIT 10`).all();
        return (rows.results || []).map((row) => ({
            day: row.day || "",
            at: Number(row.created_at) || 0,
            summary: row.summary || "",
            usage: parseJson(row.usage || "") || null,
            steps: parseJson(row.steps || "") || null
        }));
    } catch {
        return [];
    }
}

async function readCounts(env) {
    if (!env.DB) return null;
    try {
        const [conv, know] = await Promise.all([
            env.DB.prepare(`SELECT COUNT(*) AS c, MAX(updated_at) AS m FROM conversations`).first(),
            env.DB.prepare(`SELECT COUNT(*) AS c FROM knowledge`).first()
        ]);
        return {
            conversations: Number(conv?.c) || 0,
            last_conversation_at: Number(conv?.m) || 0,
            knowledge: Number(know?.c) || 0
        };
    } catch {
        return null;
    }
}

async function readPrivate(env) {
    if (!env.DB) return null;
    try {
        const [convRows, cronRows] = await Promise.all([
            env.DB.prepare(`SELECT name, updated_at, length(messages) AS len FROM conversations ORDER BY updated_at DESC LIMIT 8`).all(),
            env.DB.prepare(`SELECT key, substr(value, 1, 200) AS value, updated_at FROM cron_state ORDER BY key`).all()
        ]);
        return {
            conversations: (convRows.results || []).map((row) => ({
                name: row.name || "",
                at: Number(row.updated_at) || 0,
                bytes: Number(row.len) || 0
            })),
            cron: (cronRows.results || []).map((row) => ({
                key: row.key,
                value: row.value || "",
                at: Number(row.updated_at) || 0
            }))
        };
    } catch {
        return null;
    }
}

async function readDeployments(env) {
    const token = (env.CLOUDFLARE_API_TOKEN || "").trim();
    if (!token) return null;
    try {
        const response = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountIdOf(env)}/pages/projects/flx-lux/deployments?per_page=8`,
            { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }
        );
        if (!response.ok) return null;
        const data = await response.json().catch(() => null);
        const list = Array.isArray(data?.result) ? data.result : [];
        return list.map((item) => ({
            id: String(item.id || ""),
            url: item.url || "",
            environment: item.environment || "",
            created_at: item.created_on ? Date.parse(item.created_on) : 0,
            stage: item.latest_stage?.name || "",
            status: item.latest_stage?.status || ""
        }));
    } catch {
        return null;
    }
}

function envFlags(env) {
    return {
        deepseek: Boolean((env.DEEPSEEK_API_KEY || "").trim()),
        github: Boolean((env.GITHUB_TOKEN || "").trim()),
        cloudflare: Boolean((env.CLOUDFLARE_API_TOKEN || "").trim()),
        bridge: Boolean((env.LOCAL_TOOLS_CONTROL_TOKEN || "").trim()),
        mail: Boolean(env.MAIL_DB),
        vectorize: Boolean(env.VECTORIZE),
        workers_ai: Boolean(env.AI),
        cron: Boolean((env.CRON_KEY || "").trim()),
        status_key: Boolean((env.STATUS_KEY || "").trim())
    };
}

async function readCache(env, key) {
    if (!env.DB) return null;
    try {
        const row = await env.DB.prepare(`SELECT value, updated_at FROM cron_state WHERE key = ?`).bind(key).first();
        if (!row) return null;
        return { value: parseJson(row.value || ""), at: Number(row.updated_at) || 0 };
    } catch {
        return null;
    }
}

async function writeCache(env, key, payload) {
    if (!env.DB) return;
    try {
        await env.DB.prepare(
            `INSERT INTO cron_state (key, value, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        ).bind(key, JSON.stringify(payload), Date.now()).run();
    } catch {}
}

function check(id, name, ok, detail, ms) {
    return { id, name, ok: Boolean(ok), detail: detail || "", ms: ms || 0 };
}

async function timed(fn) {
    const started = Date.now();
    try {
        const result = await fn();
        return { result, ms: Date.now() - started };
    } catch (error) {
        return { error: String(error?.message || error).slice(0, 160), ms: Date.now() - started };
    }
}

async function collectLight(env) {
    const now = Date.now();
    const [state, bridge, balance, usage, nights, counts, deployments] = await Promise.all([
        readState(env),
        checkBridge(env),
        checkBalance(env),
        readUsage(env),
        readNight(env),
        readCounts(env),
        readDeployments(env)
    ]);

    let pcStatus = null;
    let serverLive = null;
    if (bridge.ok) {
        const [pc, server] = await Promise.all([
            bridgeCall(env, "get_server_status", { target: "pc" }, 8000),
            bridgeCall(env, "get_server_status", { target: "server" }, 8000)
        ]);
        pcStatus = pc;
        serverLive = server;
    }

    const heartbeatAt = Number(state.last_heartbeat_at?.value || 0);
    const info = parseJson(state.heartbeat_info?.value || "") || {};
    const heartbeatAge = heartbeatAt ? Math.round((now - heartbeatAt) / 1000) : null;

    return {
        time: new Date(now).toISOString(),
        balance,
        model: (env.NIGHT_MODEL || getDefaultChatModel(env) || "deepseek-flash"),
        env: envFlags(env),
        pc: {
            ok: bridge.ok,
            latency_ms: bridge.latency_ms,
            tools: bridge.tools,
            status: pcStatus
        },
        server: {
            ok: heartbeatAge !== null && heartbeatAge < 900,
            heartbeat_age_s: heartbeatAge,
            host: info.host || serverLive?.hostname || "",
            mem: info.mem || "",
            disk_percent: Number(info.disk_percent) || 0,
            failed_services: Number(info.failed_services) || 0,
            uptime: info.uptime || "",
            live: serverLive
        },
        cloud: {
            ok: true,
            deployments: deployments || []
        },
        usage,
        nights,
        counts,
        night: {
            day: state.night_day?.value || "",
            summary: String(state.night_summary?.value || "").slice(0, 1200),
            at: state.night_summary?.updated_at || 0
        },
        wake: {
            status: state.wake_status?.value || "",
            detail: String(state.wake_detail?.value || "").slice(0, 300),
            at: Number(state.wake_updated?.value || 0)
        },
        deploy: {
            id: state.pages_deploy_id?.value || "",
            status: state.pages_deploy_status?.value || "",
            at: state.pages_deploy_id?.updated_at || 0
        },
        alert_at: Number(state.last_alert_at?.value || 0),
        mail_last_id: state.mail_last_id?.value || "",
        github_since: state.github_since?.value || ""
    };
}

function passiveChecks(base) {
    const list = [];
    list.push(check("site", "云端站点", true, siteBase(env).replace(/^https?:\/\//, "") + " 可访问", 0));
    list.push(check(
        "balance",
        "DeepSeek 余额",
        base.balance?.ok && (base.balance.cny || 0) > 0,
        base.balance?.ok ? "¥" + Number(base.balance.cny).toFixed(2) : (base.balance?.error || "查询失败"),
        0
    ));
    list.push(check(
        "bridge",
        "电脑桥接",
        base.pc.ok,
        base.pc.ok ? "延迟 " + base.pc.latency_ms + " ms · " + (base.pc.tools || []).length + " 个工具" : "电脑离线或隧道断开",
        base.pc.latency_ms
    ));
    list.push(check(
        "server",
        "服务器心跳",
        base.server.ok,
        base.server.ok ? "上次心跳 " + (base.server.heartbeat_age_s || 0) + " 秒前" : "心跳中断",
        0
    ));
    list.push(check(
        "deploy",
        "最近部署",
        base.deploy.status === "success",
        (base.deploy.id || "-").slice(0, 8) + " · " + (base.deploy.status || "-"),
        0
    ));
    const missing = Object.entries({
        deepseek: "DeepSeek Key",
        github: "GitHub Token",
        cloudflare: "Cloudflare Token",
        bridge: "桥接令牌",
        mail: "邮件库",
        vectorize: "向量索引",
        workers_ai: "Workers AI",
        cron: "定时密钥",
        status_key: "面板密钥"
    }).filter(([key]) => !base.env?.[key]).map(([, label]) => label);
    list.push(check("env", "密钥配置", missing.length === 0, missing.length ? "缺失：" + missing.join("、") : "全部已配置", 0));
    return list;
}

async function deepChecks(env, base) {
    const list = [];
    const key = (env.DEEPSEEK_API_KEY || "").trim();

    const site = await timed(async () => {
        const response = await fetch(`${siteBase(env)}/`, { signal: AbortSignal.timeout(8000) });
        return response.status;
    });
    list.push(check("site", "云端站点", !site.error && site.result === 200, site.error || "HTTP " + site.result, site.ms));

    const chat = await timed(async () => {
        const response = await fetch(`${siteBase(env)}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: [{ role: "user", content: "ping" }] }),
            signal: AbortSignal.timeout(8000)
        });
        return response.status;
    });
    list.push(check("chat_route", "聊天接口", !chat.error && [401, 400].includes(chat.result), chat.error || "HTTP " + chat.result + (chat.result === 401 ? "（未登录属正常）" : ""), chat.ms));

    const model = await timed(async () => {
        const usedModel = (env.NIGHT_MODEL || getDefaultChatModel(env) || "").trim();
        const target = resolveChatProvider(env, usedModel);
        if (!target) throw new Error("模型 " + usedModel + " 未配置上游");
        if (!target.key) throw new Error("未配置 " + target.provider.label + " 的 key");
        const response = await fetch(target.url, {
            method: "POST",
            headers: { Authorization: `Bearer ${target.key}`, "Content-Type": "application/json" },
            body: JSON.stringify({ model: usedModel, messages: [{ role: "user", content: "ping" }], max_tokens: 1, stream: false }),
            signal: AbortSignal.timeout(15000)
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error("HTTP " + response.status + " " + clip(body?.error?.message || "", 80));
        return body?.model || usedModel;
    });
    list.push(check("model", "模型调用", !model.error, model.error || "成功 · " + model.result + "（消耗约 1 token）", model.ms));

    const balance = await timed(async () => {
        const response = await fetch("https://api.deepseek.com/user/balance", {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        const info = (data?.balance_infos || [])[0];
        return Number(info?.total_balance || 0);
    });
    list.push(check("balance", "余额查询", !balance.error, balance.error || "¥" + Number(balance.result).toFixed(2), balance.ms));

    const github = await timed(async () => {
        const token = (env.GITHUB_TOKEN || "").trim();
        if (!token) throw new Error("未配置 token");
        const response = await fetch("https://api.github.com/user", {
            headers: { Authorization: `Bearer ${token}`, "User-Agent": "lux-status" },
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        return { login: data.login, left: response.headers.get("x-ratelimit-remaining") };
    });
    list.push(check("github", "GitHub", !github.error, github.error || `${github.result.login} · 剩余额度 ${github.result.left}`, github.ms));

    const pages = await timed(async () => {
        const token = (env.CLOUDFLARE_API_TOKEN || "").trim();
        if (!token) throw new Error("未配置 token");
        const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountIdOf(env)}/pages/projects?per_page=5`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(8000)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.success === false) throw new Error(clip(data?.errors?.[0]?.message || "HTTP " + response.status, 80));
        return (data?.result || []).length;
    });
    list.push(check("cf_pages", "Cloudflare Pages", !pages.error, pages.error || pages.result + " 个项目可读", pages.ms));

    const zones = await timed(async () => {
        const token = (env.CLOUDFLARE_API_TOKEN || "").trim();
        if (!token) throw new Error("未配置 token");
        const response = await fetch("https://api.cloudflare.com/client/v4/zones?per_page=1", {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(8000)
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.success === false) throw new Error(clip(data?.errors?.[0]?.message || "HTTP " + response.status, 80));
        return (data?.result || []).length;
    });
    list.push(check("cf_zones", "Cloudflare Zone/DNS", !zones.error, zones.error || "可读 " + zones.result + " 个 zone（DNS 权限正常）", zones.ms));

    const bridge = await timed(async () => {
        const response = await fetch("https://pc.example.com/health", { signal: AbortSignal.timeout(6000) });
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.status;
    });
    list.push(check("bridge", "电脑桥接", !bridge.error, bridge.error || "正常 · " + (base.pc.tools || []).length + " 个工具", bridge.ms));

    const pcEcho = await timed(async () => {
        const result = await bridgeCall(env, "run_server_command", { target: "pc", command: "echo LUX_OK" }, 12000);
        if (!result || result.error) throw new Error(result?.error || "无响应");
        const text = typeof result === "string" ? result : JSON.stringify(result);
        if (!text.includes("LUX_OK")) throw new Error(clip(text, 120));
        return "命令执行正常";
    });
    list.push(check("pc_exec", "电脑命令执行", !pcEcho.error, pcEcho.error || pcEcho.result, pcEcho.ms));

    const srvEcho = await timed(async () => {
        const result = await bridgeCall(env, "run_server_command", { target: "server", command: "echo LUX_OK" }, 12000);
        if (!result || result.error) throw new Error(result?.error || "无响应");
        const text = typeof result === "string" ? result : JSON.stringify(result);
        if (!text.includes("LUX_OK")) throw new Error(clip(text, 120));
        return "命令执行正常";
    });
    list.push(check("srv_exec", "服务器命令执行", !srvEcho.error, srvEcho.error || srvEcho.result, srvEcho.ms));

    const services = await timed(async () => {
        const result = await bridgeCall(env, "run_server_command", {
            target: "server",
            command: "for s in openclaw-gateway lux-wake-agent cloudflared; do printf '%s=' $s; systemctl is-active $s 2>/dev/null || true; done"
        }, 12000);
        if (!result || result.error) throw new Error(result?.error || "无响应");
        const text = typeof result === "string" ? result : String(result.stdout || result.output || JSON.stringify(result));
        if (!/openclaw-gateway=active/.test(text)) throw new Error(clip(text, 140));
        return text.replace(/\n/g, " ").trim();
    });
    list.push(check("services", "服务器服务", !services.error, services.error || services.result, services.ms));

    const tunnel = await timed(async () => {
        const response = await fetch("https://s.example.com/health", { signal: AbortSignal.timeout(6000) });
        return response.status;
    });
    list.push(check("tunnel", "备用隧道", !tunnel.error && tunnel.result === 200, tunnel.error || "HTTP " + tunnel.result, tunnel.ms));

    if (base.counts) {
        const ageHours = base.counts.last_conversation_at ? (Date.now() - base.counts.last_conversation_at) / 3600000 : null;
        list.push(check(
            "conversations",
            "会话存储",
            base.counts.conversations > 0,
            base.counts.conversations + " 个会话" + (ageHours !== null ? " · 最近 " + ageHours.toFixed(1) + " 小时前" : ""),
            0
        ));
    }

    return list;
}

export const onRequestGet = runApi("api/status", async ({ request, env }) => {
    const url = new URL(request.url);
    const deep = url.searchParams.get("deep") === "1";
    const authed = hasKey(env, url);
    const deepRun = deep && authed;
    const cacheKey = deepRun ? CACHE_DEEP : CACHE_LIGHT;
    const ttl = deepRun ? TTL_DEEP : TTL_LIGHT;

    const cached = await readCache(env, cacheKey);
    const fresh = cached?.value && Date.now() - cached.at < ttl;
    let payload;
    if (fresh) {
        payload = cached.value;
    } else {
        const base = await collectLight(env);
        let checks = passiveChecks(base);
        if (deepRun) {
            checks = await deepChecks(env, base);
        }
        payload = { ...base, checks, deep };
        await writeCache(env, cacheKey, payload);
    }
    return out({
        ...payload,
        private: authed ? await readPrivate(env) : null,
        cached: Boolean(fresh),
        cache_age_s: fresh ? Math.round((Date.now() - cached.at) / 1000) : 0
    });
});

export const onRequestOptions = runApi("api/status", async () => new Response(null, { status: 204, headers: CORS }));
