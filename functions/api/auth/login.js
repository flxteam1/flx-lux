import {hashPassword, createSession, sessionCookieHeader} from "../../_shared/auth.js";
import {verifyTurnstile} from "../../_shared/turnstile.js";

const MAX_LOGIN_BODY_BYTES = 4096;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;

export async function onRequestPost({request: request, env: env}) {
    let body;
    try {
        const raw = await request.text();
        if (raw.length > MAX_LOGIN_BODY_BYTES) return errorResponse("请求内容过大", 413);
        body = JSON.parse(raw);
    } catch {
        return errorResponse("请求格式错误", 400);
    }
    const username = String(body?.username || "").trim().slice(0, 64);
    const password = String(body?.password || "");
    if (!username || !password) {
        return errorResponse("请输入用户名和密码", 400);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (await isRateLimited(env, ip)) {
        return errorResponse("尝试次数过多，请 10 分钟后再试", 429);
    }

    const turnstile = await verifyTurnstile(request, env, body?.turnstileToken);
    if (!turnstile.ok) {
        await recordFailure(env, ip, username);
        return errorResponse(turnstile.message || "人机验证未通过，请重试", 403);
    }

    const user = await env.DB.prepare("SELECT id, password_hash, salt FROM users WHERE username = ?").bind(username).first();
    if (!user) {
        await recordFailure(env, ip, username);
        return errorResponse("用户名或密码错误", 401);
    }
    const hash = await hashPassword(password, user.salt);
    if (!constantTimeEqual(hash, user.password_hash)) {
        await recordFailure(env, ip, username);
        return errorResponse("用户名或密码错误", 401);
    }

    await clearFailures(env, ip);
    const session = await createSession(env, user.id);
    return Response.json({
        username: username
    }, {
        status: 200,
        headers: {
            "Set-Cookie": sessionCookieHeader(session.token, session.expiresAt)
        }
    });
}

async function isRateLimited(env, ip) {
    try {
        const row = await env.DB.prepare(
            "SELECT COUNT(*) AS failures FROM login_attempts WHERE ip = ? AND attempted_at > ?"
        ).bind(ip, Date.now() - FAILURE_WINDOW_MS).first();
        return Number(row?.failures || 0) >= MAX_FAILURES;
    } catch (error) {
        console.error("登录限流查询失败:", error);
        return false;
    }
}

async function recordFailure(env, ip, username) {
    try {
        await env.DB.prepare(
            "INSERT INTO login_attempts (ip, username, attempted_at) VALUES (?, ?, ?)"
        ).bind(ip, username, Date.now()).run();
        await env.DB.prepare(
            "DELETE FROM login_attempts WHERE attempted_at < ?"
        ).bind(Date.now() - 24 * 60 * 60 * 1000).run();
    } catch (error) {
        console.error("记录登录失败次数失败:", error);
    }
}

async function clearFailures(env, ip) {
    try {
        await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
    } catch (error) {
        console.error("清理登录失败次数失败:", error);
    }
}

function constantTimeEqual(left, right) {
    const a = String(left || "");
    const b = String(right || "");
    let diff = a.length ^ b.length;
    const length = Math.max(a.length, b.length);
    for (let index = 0; index < length; index += 1) {
        diff |= (index < a.length ? a.charCodeAt(index) : 0) ^ (index < b.length ? b.charCodeAt(index) : 0);
    }
    return diff === 0;
}

function errorResponse(message, status) {
    return Response.json({
        error: {
            message: message
        }
    }, {
        status: status
    });
}
