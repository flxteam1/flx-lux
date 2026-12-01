import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {prepareChatRequest} from "../_shared/chat-request.js";
import {jsonError, runApi} from "../_shared/api.js";
import {resolveChatProvider} from "../_shared/config.js";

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
    return proxyChat(env, model, prepared.body, requestId);
});

export async function proxyChat(env, model, body, requestId) {
    const target = resolveChatProvider(env, model);
    if (!target) {
        return jsonError(400, `模型「${model}」没有匹配的上游服务，请在 CHAT_PROVIDERS_JSON 中为它配置 provider`, {
            request_id: requestId,
            stage: "config"
        });
    }
    if (!target.key) {
        return jsonError(500, `Cloudflare 未配置 ${target.provider.label} 的 API Key（环境变量 ${target.provider.keyEnv || "key"}）`, {
            request_id: requestId,
            stage: "config"
        });
    }
    try {
        const upstream = await fetch(target.url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${target.key}`,
                "Content-Type": "application/json"
            },
            body
        });
        if (!upstream.ok) {
            let message = `${target.provider.label} 返回错误（${upstream.status}）`;
            try {
                const data = await upstream.json();
                message = data?.error?.message || data?.message || message;
            } catch {}
            return jsonError(upstream.status, message, {request_id: requestId, stage: "upstream"});
        }
        const responseHeaders = new Headers;
        const upstreamContentType = upstream.headers.get("Content-Type");
        if (upstreamContentType) responseHeaders.set("Content-Type", upstreamContentType);
        return new Response(upstream.body, {status: upstream.status, headers: responseHeaders});
    } catch (error) {
        console.error(`${target.provider.label} proxy request failed:`, error);
        return jsonError(502, `无法连接 ${target.provider.label}，请稍后重试`, {request_id: requestId, stage: "proxy"});
    }
}
