import {getSessionUser, unauthorizedResponse} from "../../_shared/auth.js";

export async function onRequestGet({request: request, env: env}) {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    const user = await env.DB.prepare("SELECT username FROM users WHERE id = ?").bind(userId).first();
    if (!user) return unauthorizedResponse();
    return Response.json({
        username: user.username
    });
}
