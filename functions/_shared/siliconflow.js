import {jsonError} from "./api.js";

export async function proxyToSiliconFlow({request: request, env: env}, endpoint, requestId) {
    if (!env.SILICONFLOW_API_KEY) {
        return jsonError(500, "Cloudflare 未配置 SILICONFLOW_API_KEY", {request_id: requestId, stage: "config"});
    }
    const headers = new Headers({
        Authorization: `Bearer ${env.SILICONFLOW_API_KEY}`
    });
    const contentType = request.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);
    try {
        const upstream = await fetch(`https://api.siliconflow.cn${endpoint}`, {
            method: "POST",
            headers: headers,
            body: request.body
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
        console.error("SiliconFlow proxy request failed:", error);
        return jsonError(502, "无法连接 SiliconFlow，请稍后重试", {request_id: requestId, stage: "proxy"});
    }
}

async function extractErrorMessage(upstream) {
    try {
        const body = await upstream.json();
        return body?.error?.message || body?.message || `上游服务返回错误（${upstream.status}）`;
    } catch {
        return `上游服务返回错误（${upstream.status}）`;
    }
}
