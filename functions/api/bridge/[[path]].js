import { getSessionUser, unauthorizedResponse } from "../../_shared/auth.js";
import { runApi } from "../../_shared/api.js";

const UPSTREAM = "https://pc.example.com";
const ALLOWED_ACTIONS = new Set(["health", "tools", "control", "download"]);

export const onRequest = runApi("api/bridge", async ({ request, env, params }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    const segments = Array.isArray(params.path) ? params.path.filter(Boolean) : [];
    const action = segments[0] || "health";
    if (!ALLOWED_ACTIONS.has(action) || segments.length > 1) {
        return Response.json({ error: "未知的桥接路径" }, { status: 404 });
    }
    if (request.method !== "GET" && request.method !== "POST") {
        return Response.json({ error: "不支持的请求方法" }, { status: 405 });
    }

    const token = (env.LOCAL_TOOLS_CONTROL_TOKEN || "").trim();
    if (!token) {
        return Response.json({ error: "服务器尚未配置电脑控制令牌" }, { status: 503 });
    }

    const target = new URL(`${UPSTREAM}/${action}`);
    if (action === "download") {
        const source = new URL(request.url);
        target.search = source.search;
    }

    const headers = new Headers();
    headers.set("Authorization", `Bearer ${token}`);
    const contentType = request.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);

    let upstream;
    try {
        upstream = await fetch(target.toString(), {
            method: request.method,
            headers: headers,
            body: request.method === "POST" ? await request.arrayBuffer() : undefined
        });
    } catch (error) {
        return Response.json({
            error: `电脑桥接暂时不可达：${String(error?.message || error).slice(0, 160)}`
        }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const out = new Headers();
    out.set("Content-Type", upstream.headers.get("Content-Type") || "application/json; charset=utf-8");
    const disposition = upstream.headers.get("Content-Disposition");
    if (disposition) out.set("Content-Disposition", disposition);
    out.set("Cache-Control", "no-store");

    return new Response(upstream.body, { status: upstream.status, headers: out });
});
