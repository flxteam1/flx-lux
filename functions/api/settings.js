import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

export const onRequestGet = runApi("api/settings#get", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const row = await env.DB.prepare("SELECT data, updated_at FROM settings WHERE user_id = ?").bind(userId).first();
    if (!row) return Response.json({data: null});
    return Response.json({data: JSON.parse(row.data), updatedAt: row.updated_at});
});

export const onRequestPut = runApi("api/settings#put", async (context) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({error: {message: "请求格式错误"}}, {status: 400});
    }
    const data = body?.data;
    if (data === undefined) {
        return Response.json({error: {message: "缺少 data"}}, {status: 400});
    }
    const updatedAt = Date.now();
    await env.DB.prepare("INSERT OR REPLACE INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)").bind(userId, JSON.stringify(data), updatedAt).run();
    return Response.json({ok: true, updatedAt: updatedAt});
});
