import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";
import { runApi } from "../_shared/api.js";

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

export const onRequestPost = runApi("api/cloudflare", async ({ request, env }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    const token = typeof env.CLOUDFLARE_API_TOKEN === "string" ? env.CLOUDFLARE_API_TOKEN.trim() : "";
    if (!token) {
        return Response.json(
            { success: false, errors: [{ message: "服务器未配置 CLOUDFLARE_API_TOKEN" }] },
            { status: 503, headers: { "Cache-Control": "no-store" } }
        );
    }

    let payload;
    try {
        payload = await request.json();
    } catch {
        return Response.json(
            { success: false, errors: [{ message: "请求体不是合法 JSON" }] },
            { status: 400, headers: { "Cache-Control": "no-store" } }
        );
    }

    const method = String(payload?.method || "GET").toUpperCase();
    if (!ALLOWED_METHODS.has(method)) {
        return Response.json(
            { success: false, errors: [{ message: "不支持的 HTTP 方法" }] },
            { status: 400, headers: { "Cache-Control": "no-store" } }
        );
    }

    const apiPath = typeof payload?.path === "string" ? payload.path.trim() : "";
    if (!apiPath.startsWith("/") || apiPath.includes("..") || apiPath.length > 2048) {
        return Response.json(
            { success: false, errors: [{ message: "API 路径无效，必须以 / 开头" }] },
            { status: 400, headers: { "Cache-Control": "no-store" } }
        );
    }

    const init = {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
        }
    };
    if (method !== "GET") {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(payload?.body && typeof payload.body === "object" ? payload.body : {});
    }

    let upstream;
    try {
        upstream = await fetch(`https://api.cloudflare.com/client/v4${apiPath}`, init);
    } catch (error) {
        return Response.json(
            { success: false, errors: [{ message: `连接 Cloudflare 失败：${error.message}` }] },
            { status: 502, headers: { "Cache-Control": "no-store" } }
        );
    }

    const data = await upstream.json().catch(() => null);
    if (data === null) {
        return Response.json(
            { success: false, errors: [{ message: "Cloudflare 返回了非 JSON 响应" }] },
            { status: 502, headers: { "Cache-Control": "no-store" } }
        );
    }
    if ((upstream.status === 401 || upstream.status === 403) && data && Array.isArray(data.errors) && data.errors.length > 0) {
        const first = data.errors[0] || {};
        data.errors[0] = {
            code: first.code,
            message: `当前 Cloudflare Token 没有这个接口的权限（${first.code || upstream.status}）：${first.message || "Authentication error"}。不要重试同一个接口。`
        };
    }
    return Response.json(data, {
        status: upstream.status,
        headers: { "Cache-Control": "no-store" }
    });
});
