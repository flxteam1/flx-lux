import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";
import {deleteKnowledgeIndex, ensureBuiltInKnowledge, indexKnowledgeEntry, searchKnowledgeEntries} from "../_shared/knowledge.js";

const MAX_TITLE_LENGTH = 120;
const MAX_CONTENT_LENGTH = 5000;

async function handleGet(context) {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    await ensureBuiltInKnowledge(env.DB, userId);

    const url = new URL(request.url);
    const query = (url.searchParams.get("q") || "").trim().slice(0, 200);
    const result = query
        ? {results: await searchKnowledgeEntries(env.DB, env, userId, query, 20, (promise) => context.waitUntil(promise))}
        : await env.DB.prepare(
            "SELECT id, title, content, source, created_at AS createdAt, updated_at AS updatedAt FROM knowledge WHERE user_id = ? ORDER BY CASE WHEN source = 'builtin' THEN 0 ELSE 1 END, updated_at DESC LIMIT 100"
        ).bind(userId).all();
    return Response.json(result.results || []);
}

async function handlePost({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const body = await readBody(request);
    if (body.response) return body.response;

    const title = normalizeText(body.data.title);
    const content = normalizeText(body.data.content);
    if (!title || !content) {
        return Response.json({error: {message: "标题和内容不能为空"}}, {status: 400});
    }
    if (title.length > MAX_TITLE_LENGTH || content.length > MAX_CONTENT_LENGTH) {
        return Response.json({error: {message: "标题最多 120 字，内容最多 5000 字"}}, {status: 400});
    }

    const existing = await env.DB.prepare(
        "SELECT id, created_at AS createdAt FROM knowledge WHERE user_id = ? AND title = ? AND source = 'user'"
    ).bind(userId, title).first();
    if (existing) {
        const updatedAt = Date.now();
        await env.DB.prepare(
            "UPDATE knowledge SET content = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).bind(content, updatedAt, existing.id, userId).run();
        await tryIndex(env, userId, {id: existing.id, title, content, source: "user"});
        return Response.json({id: existing.id, title, content, source: "user", createdAt: existing.createdAt, updatedAt});
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
        "INSERT INTO knowledge (id, user_id, title, content, source, created_at, updated_at) VALUES (?, ?, ?, ?, 'user', ?, ?)"
    ).bind(id, userId, title, content, now, now).run();
    await tryIndex(env, userId, {id, title, content, source: "user"});
    return Response.json({id, title, content, source: "user", createdAt: now, updatedAt: now}, {status: 201});
}

async function handlePut({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const body = await readBody(request);
    if (body.response) return body.response;

    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return Response.json({error: {message: "缺少知识条目 ID"}}, {status: 400});
    const existing = await env.DB.prepare(
        "SELECT id, title, content, source, created_at AS createdAt FROM knowledge WHERE id = ? AND user_id = ?"
    ).bind(id, userId).first();
    if (!existing) return Response.json({error: {message: "知识条目不存在"}}, {status: 404});
    if (existing.source === "builtin") {
        return Response.json({error: {message: "内置知识条目不可修改"}}, {status: 403});
    }

    const title = body.data.title === undefined ? existing.title : normalizeText(body.data.title);
    const content = body.data.content === undefined ? existing.content : normalizeText(body.data.content);
    if (!title || !content) {
        return Response.json({error: {message: "标题和内容不能为空"}}, {status: 400});
    }
    if (title.length > MAX_TITLE_LENGTH || content.length > MAX_CONTENT_LENGTH) {
        return Response.json({error: {message: "标题最多 120 字，内容最多 5000 字"}}, {status: 400});
    }
    const updatedAt = Date.now();
    await env.DB.prepare(
        "UPDATE knowledge SET title = ?, content = ?, updated_at = ? WHERE id = ? AND user_id = ?"
    ).bind(title, content, updatedAt, id, userId).run();
    await tryIndex(env, userId, {id, title, content, source: existing.source});
    return Response.json({...existing, title, content, updatedAt});
}

async function handleDelete({request, env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return Response.json({error: {message: "缺少知识条目 ID"}}, {status: 400});
    const existing = await env.DB.prepare(
        "SELECT source FROM knowledge WHERE id = ? AND user_id = ?"
    ).bind(id, userId).first();
    if (!existing) return Response.json({error: {message: "知识条目不存在"}}, {status: 404});
    if (existing.source === "builtin") {
        return Response.json({error: {message: "内置知识条目不可删除"}}, {status: 403});
    }
    try {
        await deleteKnowledgeIndex(env.DB, env, userId, id);
    } catch (error) {
        console.error("删除 Cloudflare 知识库索引失败:", error);
        return Response.json({error: {message: "云端知识库索引删除失败，知识条目未删除，请稍后重试"}}, {status: 503});
    }
    await env.DB.prepare("DELETE FROM knowledge WHERE id = ? AND user_id = ?").bind(id, userId).run();
    return Response.json({ok: true});
}

export const onRequestGet = runApi("api/knowledge:get", handleGet);
export const onRequestPost = runApi("api/knowledge:post", handlePost);
export const onRequestPut = runApi("api/knowledge:put", handlePut);
export const onRequestDelete = runApi("api/knowledge:delete", handleDelete);

async function tryIndex(env, userId, entry) {
    try {
        await indexKnowledgeEntry(env.DB, env, userId, entry);
    } catch (error) {
        console.error("知识库索引写入失败（保存已成功）:", error);
    }
}

async function readBody(request) {
    try {
        const data = await request.json();
        return data && typeof data === "object" ? {data} : {response: Response.json({error: {message: "请求格式错误"}}, {status: 400})};
    } catch {
        return {response: Response.json({error: {message: "请求格式错误"}}, {status: 400})};
    }
}

function normalizeText(value) {
    return typeof value === "string" ? value.trim() : "";
}
