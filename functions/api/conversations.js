import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

export const onRequestGet = runApi("api/conversations#get", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const rows = await env.DB.prepare("SELECT id, name, messages, updated_at FROM conversations WHERE user_id = ?").bind(userId).all();
    const data = (rows.results || []).map(row => ({
        id: row.id,
        name: row.name,
        messages: parseMessages(row),
        updatedAt: row.updated_at
    }));
    if (new URL(request.url).searchParams.get("includeDeleted") === "1") {
        const deletedRows = await env.DB.prepare(
            "SELECT d.conversation_id FROM conversation_deletions d LEFT JOIN conversations c ON c.user_id = d.user_id AND c.id = d.conversation_id WHERE d.user_id = ? AND d.deleted_at >= COALESCE(c.updated_at, 0)"
        ).bind(userId).all();
        return Response.json({
            conversations: data,
            deletedIds: (deletedRows.results || []).map(row => row.conversation_id)
        });
    }
    return Response.json(data);
});

export const onRequestPost = runApi("api/conversations#post", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({error: {message: "请求格式错误"}}, {status: 400});
    }
    if (body?.conversations && Array.isArray(body.conversations)) {
        const batch = body.conversations;
        for (const item of batch) {
            const id = String(item?.id || "").trim();
            const name = String(item?.name || "未命名对话").trim();
            const messages = item?.messages;
            const updatedAt = typeof item?.updatedAt === "number" ? item.updatedAt : Date.now();
            if (!id || !Array.isArray(messages)) continue;
            await upsertConversation(env.DB, userId, id, name, messages, updatedAt);
        }
        return Response.json({ok: true});
    }
    const id = String(body?.id || "").trim();
    const name = String(body?.name || "未命名对话").trim();
    const messages = body?.messages;
    const updatedAt = typeof body?.updatedAt === "number" ? body.updatedAt : Date.now();
    if (!id || !Array.isArray(messages)) {
        return Response.json({error: {message: "缺少必要字段"}}, {status: 400});
    }
    await upsertConversation(env.DB, userId, id, name, messages, updatedAt);
    return Response.json({ok: true});
});

function parseMessages(row) {
    try {
        const parsed = JSON.parse(row.messages);
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.error(`对话 ${row.id} 的消息数据损坏，按空消息返回:`, error);
        return [];
    }
}

async function upsertConversation(db, userId, id, name, messages, updatedAt) {
    await db.prepare(
        "INSERT INTO conversations (user_id, id, name, messages, updated_at) SELECT ?, ?, ?, ?, ? WHERE ? > COALESCE((SELECT deleted_at FROM conversation_deletions WHERE user_id = ? AND conversation_id = ?), 0) ON CONFLICT(user_id, id) DO UPDATE SET name = excluded.name, messages = excluded.messages, updated_at = excluded.updated_at WHERE excluded.updated_at >= conversations.updated_at AND excluded.updated_at > COALESCE((SELECT deleted_at FROM conversation_deletions WHERE user_id = excluded.user_id AND conversation_id = excluded.id), 0)"
    ).bind(userId, id, name, JSON.stringify(messages), updatedAt, updatedAt, userId, id).run();
}

export const onRequestDelete = runApi("api/conversations#delete", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) return Response.json({error: {message: "缺少对话 ID"}}, {status: 400});
    const deletedAt = Date.now();
    await env.DB.prepare(
        "INSERT INTO conversation_deletions (user_id, conversation_id, deleted_at) VALUES (?, ?, ?) ON CONFLICT(user_id, conversation_id) DO UPDATE SET deleted_at = MAX(deleted_at, excluded.deleted_at)"
    ).bind(userId, id, deletedAt).run();
    await env.DB.prepare("DELETE FROM conversations WHERE user_id = ? AND id = ?").bind(userId, id).run();
    return Response.json({ok: true});
});
