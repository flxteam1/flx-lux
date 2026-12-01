import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const TZ_OFFSET = 8 * 60 * 60 * 1000;
const MAX_TOKENS_PER_CALL = 2000000;
const NEURON_LIMIT = 10000;
const VECTOR_INDEX_LIMIT = 3000;
const VECTOR_SEARCH_LIMIT = 3000;
const AI_SEARCH_LIMIT = 800;
const MAIL_DAY_LIMIT = 100;
const MAIL_MONTH_LIMIT = 3000;

function json(data, status = 200) {
    return Response.json(data, {status, headers: {"Cache-Control": "no-store"}});
}

function localDay(ms = Date.now()) {
    return new Date(ms + TZ_OFFSET).toISOString().slice(0, 10);
}

function localMonth(ms = Date.now()) {
    return localDay(ms).slice(0, 7);
}

function clampTokens(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.min(MAX_TOKENS_PER_CALL, Math.round(number)) : 0;
}

async function handlePost({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    let body;
    try {
        body = await request.json();
    } catch {
        return json({error: {message: "请求格式错误"}}, 400);
    }
    const promptTokens = clampTokens(body?.prompt_tokens ?? body?.promptTokens);
    const completionTokens = clampTokens(body?.completion_tokens ?? body?.completionTokens);
    if (promptTokens === 0 && completionTokens === 0) return json({success: true, skipped: true});
    const model = typeof body?.model === "string" ? body.model.trim().slice(0, 80) : "";
    const now = Date.now();
    await env.DB.prepare("INSERT INTO usage_log (day, model, prompt_tokens, completion_tokens, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(localDay(now), model || "unknown", promptTokens, completionTokens, now)
        .run();
    return json({success: true});
}

async function loadQuota(env, db, ownerState, month) {
    const quota = {
        neuronsToday: 0,
        neuronsLimit: NEURON_LIMIT,
        neuronsDate: ownerState.usage_date || "",
        vectorIndexed: 0,
        vectorIndexLimit: VECTOR_INDEX_LIMIT,
        vectorSearches: 0,
        vectorSearchLimit: VECTOR_SEARCH_LIMIT,
        aiSearchQueries: 0,
        aiSearchLimit: AI_SEARCH_LIMIT,
        aiSearchIngestBytes: 0,
        aiSearchIngestLimit: 250000,
        mailToday: 0,
        mailDayLimit: MAIL_DAY_LIMIT,
        mailMonth: 0,
        mailMonthLimit: MAIL_MONTH_LIMIT,
        reminders: 0,
        todos: 0,
        knowledge: 0,
        lastCheck: 0
    };
    quota.neuronsToday = Number.parseFloat(ownerState.usage_neurons || "0") || 0;
    const counts = await db.batch([
        db.prepare("SELECT COUNT(*) AS count FROM knowledge_search_index WHERE vectorized = 1"),
        db.prepare("SELECT COUNT(*) AS count FROM reminders WHERE status = 'pending'"),
        db.prepare("SELECT COUNT(*) AS count FROM todos WHERE done = 0"),
        db.prepare("SELECT COUNT(*) AS count FROM knowledge"),
        db.prepare("SELECT resource, count FROM cloudflare_ai_usage WHERE period = ?").bind(month),
        db.prepare("SELECT MAX(updated_at) AS lastCheck FROM cron_state")
    ]);
    quota.vectorIndexed = Number(counts[0]?.results?.[0]?.count || 0);
    quota.reminders = Number(counts[1]?.results?.[0]?.count || 0);
    quota.todos = Number(counts[2]?.results?.[0]?.count || 0);
    quota.knowledge = Number(counts[3]?.results?.[0]?.count || 0);
    for (const row of counts[4]?.results || []) {
        if (row.resource === "vectorize_queries") quota.vectorSearches = Number(row.count || 0);
        if (row.resource === "ai_search_queries") quota.aiSearchQueries = Number(row.count || 0);
        if (row.resource === "ai_search_ingest_bytes") quota.aiSearchIngestBytes = Number(row.count || 0);
    }
    quota.lastCheck = Number(counts[5]?.results?.[0]?.lastCheck || 0);
    if (env.MAIL_DB) {
        try {
            const mail = await env.MAIL_DB.batch([
                env.MAIL_DB.prepare("SELECT COUNT(*) AS count FROM email WHERE type = 1 AND datetime(create_time) >= datetime('now', '-1 day')"),
                env.MAIL_DB.prepare("SELECT COUNT(*) AS count FROM email WHERE type = 1 AND strftime('%Y-%m', create_time) = strftime('%Y-%m', 'now')")
            ]);
            quota.mailToday = Number(mail[0]?.results?.[0]?.count || 0);
            quota.mailMonth = Number(mail[1]?.results?.[0]?.count || 0);
        } catch (error) {
            console.error(JSON.stringify({event: "usage_mail_count_failed", message: String(error?.message || error)}));
        }
    }
    return quota;
}

async function loadDeepSeekBalance(env) {
    if (!env.DEEPSEEK_API_KEY) return {ok: false, message: "未配置密钥"};
    try {
        const response = await fetch("https://api.deepseek.com/user/balance", {
            headers: {Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`}
        });
        if (!response.ok) return {ok: false, message: `查询失败（${response.status}）`};
        const data = await response.json();
        const info = (data.balance_infos || [])[0];
        if (!info) return {ok: false, message: "没有余额信息"};
        return {
            ok: true,
            available: Boolean(data.is_available),
            currency: info.currency || "CNY",
            total: Number(info.total_balance || 0),
            granted: Number(info.granted_balance || 0),
            toppedUp: Number(info.topped_up_balance || 0)
        };
    } catch (error) {
        console.error(JSON.stringify({event: "usage_deepseek_balance_failed", message: String(error?.message || error)}));
        return {ok: false, message: "无法连接 DeepSeek"};
    }
}

async function handleGet({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const db = env.DB;
    const today = localDay();
    const month = localMonth();
    const since30 = localDay(Date.now() - 29 * DAY_MS);
    const seriesStart = localDay(Date.now() - 13 * DAY_MS);
    const [rows, stateRows] = await Promise.all([
        db.prepare(`SELECT day, model, SUM(prompt_tokens) AS prompt, SUM(completion_tokens) AS completion, COUNT(*) AS calls
            FROM usage_log WHERE day >= ? GROUP BY day, model`).bind(since30).all(),
        db.prepare("SELECT key, value FROM cron_state WHERE key IN ('usage_neurons', 'usage_date', 'last_heartbeat_at')").all()
    ]);
    const ownerState = {};
    for (const row of stateRows.results || []) ownerState[row.key] = row.value;
    const dayTotals = {};
    const monthTotals = {prompt: 0, completion: 0, calls: 0};
    const todayTotals = {prompt: 0, completion: 0, calls: 0};
    const weekTotals = {prompt: 0, completion: 0, calls: 0};
    const modelTotals = {};
    const weekStart = localDay(Date.now() - 6 * DAY_MS);
    for (const row of rows.results || []) {
        const prompt = Number(row.prompt || 0);
        const completion = Number(row.completion || 0);
        const calls = Number(row.calls || 0);
        monthTotals.prompt += prompt;
        monthTotals.completion += completion;
        monthTotals.calls += calls;
        if (row.day === today) {
            todayTotals.prompt += prompt;
            todayTotals.completion += completion;
            todayTotals.calls += calls;
        }
        if (row.day >= weekStart) {
            weekTotals.prompt += prompt;
            weekTotals.completion += completion;
            weekTotals.calls += calls;
        }
        const bucket = dayTotals[row.day] || {day: row.day, prompt: 0, completion: 0, calls: 0};
        bucket.prompt += prompt;
        bucket.completion += completion;
        bucket.calls += calls;
        dayTotals[row.day] = bucket;
        const modelBucket = modelTotals[row.model] || {model: row.model, prompt: 0, completion: 0, calls: 0};
        modelBucket.prompt += prompt;
        modelBucket.completion += completion;
        modelBucket.calls += calls;
        modelTotals[row.model] = modelBucket;
    }
    const daily = [];
    for (let index = 13; index >= 0; index -= 1) {
        const day = localDay(Date.now() - index * DAY_MS);
        daily.push(dayTotals[day] || {day, prompt: 0, completion: 0, calls: 0});
    }
    const models = Object.values(modelTotals).sort((a, b) => (b.prompt + b.completion) - (a.prompt + a.completion)).slice(0, 8);
    const quota = await loadQuota(env, db, ownerState, month);
    if (ownerState.last_heartbeat_at) quota.lastHeartbeat = Number(ownerState.last_heartbeat_at) || 0;
    const deepseek = await loadDeepSeekBalance(env);
    return json({
        success: true,
        today,
        month,
        todayUsage: todayTotals,
        weekUsage: weekTotals,
        monthUsage: monthTotals,
        daily,
        models,
        quota,
        deepseek
    });
}

export const onRequestGet = runApi("api/usage", handleGet);
export const onRequestPost = runApi("api/usage", handlePost);
