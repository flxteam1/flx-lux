import {proxyToSiliconFlow} from "../_shared/siliconflow.js";
import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {prepareChatRequest} from "../_shared/chat-request.js";
import {jsonError, runApi} from "../_shared/api.js";

export const onRequestPost = runApi("api/chat", async (context, requestId) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    if (!env.DEFAULT_SYSTEM_PROMPT) {
        return jsonError(500, "Cloudflare 未配置 DEFAULT_SYSTEM_PROMPT", {request_id: requestId, stage: "config"});
    }
    const prepared = await prepareChatRequest(request, env.DEFAULT_SYSTEM_PROMPT, env, userId, (promise) => context.waitUntil(promise));
    if (prepared.response) return prepared.response;
    let model = "";
    try {
        model = JSON.parse(prepared.body)?.model || "";
    } catch {}
    const upstreamRequest = new Request(request.url, {
        method: request.method,
        headers: {"Content-Type": request.headers.get("Content-Type") || "application/json"},
        body: prepared.body
    });
    if (model === "deepseek-flash") {
        return proxyToDeepSeek(upstreamRequest, env, requestId);
    }
    return proxyToSiliconFlow({request: upstreamRequest, env: env}, "/v1/chat/completions", requestId);
});

async function proxyToDeepSeek(request, env, requestId) {
    if (!env.DEEPSEEK_API_KEY) {
        return jsonError(500, "Cloudflare 未配置 DEEPSEEK_API_KEY", {request_id: requestId, stage: "config"});
    }
    try {
        const upstream = await fetch("https://api.deepseek.com/chat/completions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: request.body
        });
        if (!upstream.ok) {
            let message = `DeepSeek 返回错误（${upstream.status}）`;
            try {
                const body = await upstream.json();
                message = body?.error?.message || body?.message || message;
            } catch {}
            return jsonError(upstream.status, message, {request_id: requestId, stage: "upstream"});
        }
        const responseHeaders = new Headers;
        const upstreamContentType = upstream.headers.get("Content-Type");
        if (upstreamContentType) responseHeaders.set("Content-Type", upstreamContentType);
        return new Response(upstream.body, {status: upstream.status, headers: responseHeaders});
    } catch (error) {
        console.error("DeepSeek proxy request failed:", error);
        return jsonError(502, "无法连接 DeepSeek，请稍后重试", {request_id: requestId, stage: "proxy"});
    }
}
