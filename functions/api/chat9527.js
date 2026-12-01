import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {prepareChatRequest} from "../_shared/chat-request.js";
import {jsonError, runApi} from "../_shared/api.js";

export const onRequestPost = runApi("api/chat9527", async (context, requestId) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    if (!env.API_9527_KEY) {
        return jsonError(500, "Cloudflare 未配置 API_9527_KEY", {request_id: requestId, stage: "config"});
    }
    if (!env.DEFAULT_SYSTEM_PROMPT) {
        return jsonError(500, "Cloudflare 未配置 DEFAULT_SYSTEM_PROMPT", {request_id: requestId, stage: "config"});
    }
    const prepared = await prepareChatRequest(request, env.DEFAULT_SYSTEM_PROMPT, env, userId, (promise) => context.waitUntil(promise));
    if (prepared.response) return prepared.response;
    try {
        const upstream = await fetch("https://9527.codes/v1/chat/completions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.API_9527_KEY}`,
                "Content-Type": "application/json"
            },
            body: prepared.body
        });
        if (!upstream.ok) {
            return jsonError(upstream.status, await extractErrorMessage(upstream), {request_id: requestId, stage: "upstream"});
        }
        const responseHeaders = new Headers;
        const upstreamContentType = upstream.headers.get("Content-Type");
        if (upstreamContentType) responseHeaders.set("Content-Type", upstreamContentType);
        return new Response(upstream.body, {
            status: upstream.status,
            headers: responseHeaders
        });
    } catch (error) {
        console.error("9527 proxy request failed:", error);
        return jsonError(502, "无法连接 9527 服务，请稍后重试", {request_id: requestId, stage: "proxy"});
    }
});

async function extractErrorMessage(upstream) {
    try {
        const body = await upstream.json();
        return body?.error?.message || body?.message || `上游服务返回错误（${upstream.status}）`;
    } catch {
        return `上游服务返回错误（${upstream.status}）`;
    }
}
