import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

const MAX_CONTENT = 300;
const MAX_AHEAD_MS = 3 * 365 * 24 * 60 * 60 * 1000;
const PAST_GRACE_MS = 5 * 60 * 1000;

function json(data, status = 200) {
    return Response.json(data, {status, headers: {"Cache-Control": "no-store"}});
}

function fail(message, status = 400) {
    return json({error: {message}}, status);
}

async function readBody(request) {
    try {
        return await request.json();
    } catch {
        return {};
    }
}

function normalizeContent(value) {
    return typeof value === "string" ? value.trim().slice(0, MAX_CONTENT) : "";
}

function normalizeDueAt(value) {
    if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
    if (typeof value === "string" && value.trim()) {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
}

async function handleGet({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const rows = await env.DB.prepare(`SELECT id, content, due_at AS dueAt, status, created_at AS createdAt
        FROM reminders WHERE user_id = ? AND status = 'pending' ORDER BY due_at ASC LIMIT 50`)
        .bind(userId)
        .all();
    return json({reminders: rows.results || []});
}

async function handlePost({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const body = await readBody(request);
    const content = normalizeContent(body.content);
    const dueAt = normalizeDueAt(body.due_at ?? body.dueAt);
    if (!content) return fail("提醒内容不能为空");
    if (!dueAt) return fail("提醒时间无效，需要带时区的 ISO 时间");
    if (dueAt < Date.now() - PAST_GRACE_MS) return fail("提醒时间已经过去了");
    if (dueAt > Date.now() + MAX_AHEAD_MS) return fail("提醒时间太远（最多 3 年）");
    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare("INSERT INTO reminders (id, user_id, content, due_at, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)")
        .bind(id, userId, content, dueAt, now)
        .run();
    return json({id, content, dueAt, status: "pending", createdAt: now}, 201);
}

async function handleDelete({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return fail("缺少提醒 ID");
    const result = await env.DB.prepare("UPDATE reminders SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'pending'")
        .bind(id, userId)
        .run();
    return json({success: true, cancelled: (result.meta?.changes || 0) > 0});
}

export const onRequestGet = runApi("api/reminders", handleGet);
export const onRequestPost = runApi("api/reminders", handlePost);
export const onRequestDelete = runApi("api/reminders", handleDelete);
