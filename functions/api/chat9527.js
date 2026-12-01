import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {prepareChatRequest} from "../_shared/chat-request.js";
import {jsonError, runApi} from "../_shared/api.js";
import {proxyChat} from "./chat.js";

// 兼容旧前端：历史上部分模型走 /api/chat9527。
// 现在统一由 CHAT_PROVIDERS_JSON 决定上游地址，这里只做转发。
export const onRequestPost = runApi("api/chat9527", async (context, requestId) => {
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
