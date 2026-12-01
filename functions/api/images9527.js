import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

export const onRequestPost = runApi("api/images9527", async ({request, env}, requestId) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    if (!env.API_9527_KEY) {
        return Response.json({
            error: {
                message: "Cloudflare 未配置 API_9527_KEY"
            }
        }, {
            status: 500
        });
    }
    try {
        const upstream = await fetch("https://9527.codes/v1/images/generations", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.API_9527_KEY}`,
                "Content-Type": "application/json"
            },
            body: request.body
        });
        if (!upstream.ok) {
            return Response.json({
                error: {
                    message: await extractErrorMessage(upstream)
                }
            }, {
                status: upstream.status
            });
        }
        const responseHeaders = new Headers;
        const upstreamContentType = upstream.headers.get("Content-Type");
        if (upstreamContentType) responseHeaders.set("Content-Type", upstreamContentType);
        return new Response(upstream.body, {
            status: upstream.status,
            headers: responseHeaders
        });
    } catch (error) {
        console.error(`[${requestId}] 9527 images proxy request failed:`, error);
        return Response.json({
            error: {
                message: "无法连接 9527 生图服务，请稍后重试"
            }
        }, {
            status: 502
        });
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
