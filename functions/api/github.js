import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";
import { runApi } from "../_shared/api.js";

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const MAX_PATH_LENGTH = 2048;
const PATH_PATTERN = /^\/[A-Za-z0-9._\-/~%?=&+:#]*$/;

function fail(message, status) {
    return Response.json(
        { success: false, error: message },
        { status, headers: { "Cache-Control": "no-store" } }
    );
}

export const onRequestPost = runApi("api/github", async ({ request, env }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    const token = typeof env.GITHUB_TOKEN === "string" ? env.GITHUB_TOKEN.trim() : "";
    if (!token) return fail("服务器未配置 GITHUB_TOKEN", 503);

    let payload;
    try {
        payload = await request.json();
    } catch {
        return fail("请求体不是合法 JSON", 400);
    }

    const method = String(payload?.method || "GET").toUpperCase();
    if (!ALLOWED_METHODS.has(method)) return fail("不支持的 HTTP 方法", 400);

    const apiPath = typeof payload?.path === "string" ? payload.path.trim() : "";
    if (!apiPath.startsWith("/") || apiPath.includes("..") || apiPath.length > MAX_PATH_LENGTH || !PATH_PATTERN.test(apiPath)) {
        return fail("API 路径无效，必须以 / 开头且只能是 GitHub API 路径", 400);
    }

    const init = {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "lux-assistant"
        }
    };
    if (method !== "GET") {
        const body = payload?.body && typeof payload.body === "object" ? payload.body : {};
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
    }

    let upstream;
    try {
        upstream = await fetch(`https://api.github.com${apiPath}`, init);
    } catch (error) {
        return fail(`连接 GitHub 失败：${error.message}`, 502);
    }

    const text = await upstream.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = null;
    }
    if (data === null) {
        return fail(`GitHub 返回了非 JSON 响应（HTTP ${upstream.status}）`, 502);
    }
    return Response.json(
        { success: upstream.ok, status: upstream.status, data },
        { status: 200, headers: { "Cache-Control": "no-store" } }
    );
});
