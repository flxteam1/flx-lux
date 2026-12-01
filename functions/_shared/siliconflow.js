import {jsonError} from "./api.js";
import {getMediaProvider} from "./config.js";

export async function proxyToSiliconFlow({request: request, env: env}, endpoint, requestId) {
    const provider = getMediaProvider(env);
    if (!provider.key) {
        return jsonError(500, `Cloudflare 未配置 ${provider.name} 的 API Key（环境变量 ${provider.keyEnv} 或 MEDIA_API_KEY）`, {
            request_id: requestId,
            stage: "config"
        });
    }
    const headers = new Headers({
        Authorization: `Bearer ${provider.key}`
    });
    const contentType = request.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);
    try {
        const upstream = await fetch(`${provider.base.replace(/\/+$/, "")}${endpoint}`, {
            method: "POST",
            headers: headers,
            body: request.body
        });
        if (!upstream.ok) {
            return jsonError(upstream.status, await extractErrorMessage(upstream, provider.name), {request_id: requestId, stage: "upstream"});
        }
        const responseHeaders = new Headers;
        const upstreamContentType = upstream.headers.get("Content-Type");
        if (upstreamContentType) responseHeaders.set("Content-Type", upstreamContentType);
        return new Response(upstream.body, {
            status: upstream.status,
            headers: responseHeaders
        });
    } catch (error) {
        console.error(`${provider.name} proxy request failed:`, error);
        return jsonError(502, `无法连接 ${provider.name}，请稍后重试`, {request_id: requestId, stage: "proxy"});
    }
}

async function extractErrorMessage(upstream, name) {
    try {
        const body = await upstream.json();
        return body?.error?.message || body?.message || `${name} 返回错误（${upstream.status}）`;
    } catch {
        return `${name} 返回错误（${upstream.status}）`;
    }
}
