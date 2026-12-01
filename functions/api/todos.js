import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

const MAX_CONTENT = 300;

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

function normalizeDueDate(value) {
    if (typeof value !== "string") return "";
    const text = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

async function handleGet({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const rows = await env.DB.prepare(`SELECT id, content, due_date AS dueDate, done, created_at AS createdAt, done_at AS doneAt
        FROM todos WHERE user_id = ? AND done = 0
        ORDER BY CASE WHEN due_date IS NULL OR due_date = '' THEN 1 ELSE 0 END, due_date ASC, created_at ASC LIMIT 100`)
        .bind(userId)
        .all();
    return json({todos: rows.results || []});
}

async function handlePost({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const body = await readBody(request);
    const content = normalizeContent(body.content);
    if (!content) return fail("待办内容不能为空");
    const dueDate = normalizeDueDate(body.due_date ?? body.dueDate);
    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare("INSERT INTO todos (id, user_id, content, due_date, done, created_at) VALUES (?, ?, ?, ?, 0, ?)")
        .bind(id, userId, content, dueDate, now)
        .run();
    return json({id, content, dueDate: dueDate || null, done: 0, createdAt: now}, 201);
}

async function handlePatch({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return fail("缺少待办 ID");
    const result = await env.DB.prepare("UPDATE todos SET done = 1, done_at = ? WHERE id = ? AND user_id = ? AND done = 0")
        .bind(Date.now(), id, userId)
        .run();
    return json({success: true, completed: (result.meta?.changes || 0) > 0});
}

async function handleDelete({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return fail("缺少待办 ID");
    const result = await env.DB.prepare("DELETE FROM todos WHERE id = ? AND user_id = ?").bind(id, userId).run();
    return json({success: true, deleted: (result.meta?.changes || 0) > 0});
}

export const onRequestGet = runApi("api/todos", handleGet);
export const onRequestPost = runApi("api/todos", handlePost);
export const onRequestPatch = runApi("api/todos", handlePatch);
export const onRequestDelete = runApi("api/todos", handleDelete);
