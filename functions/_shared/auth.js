import {retryTransient} from "./api.js";

const SESSION_COOKIE = "flx_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(password, saltHex) {
    const salt = hexToBytes(saltHex);
    const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [ "deriveBits" ]);
    const bits = await crypto.subtle.deriveBits({
        name: "PBKDF2",
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256"
    }, keyMaterial, 256);
    return bytesToHex(new Uint8Array(bits));
}

export function generateSalt() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return bytesToHex(bytes);
}

export function generateToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return bytesToHex(bytes);
}

export async function getSessionUser(request, env) {
    const token = readCookie(request, SESSION_COOKIE);
    if (!token) return null;
    const now = Date.now();
    const row = await retryTransient(() => env.DB.prepare("SELECT user_id, expires_at FROM sessions WHERE token = ?").bind(token).first());
    if (!row) return null;
    if (row.expires_at < now) {
        await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
        return null;
    }
    return row.user_id;
}

export async function createSession(env, userId) {
    const token = generateToken();
    const expiresAt = Date.now() + SESSION_TTL_MS;
    await env.DB.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").bind(token, userId, expiresAt).run();
    return {
        token: token,
        expiresAt: expiresAt
    };
}

export async function destroySession(request, env) {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
}

export function sessionCookieHeader(token, expiresAt) {
    const expires = new Date(expiresAt).toUTCString();
    return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=${expires}`;
}

export function clearSessionCookieHeader() {
    return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function unauthorizedResponse() {
    return Response.json({
        error: {
            message: "请先登录"
        }
    }, {
        status: 401
    });
}

function readCookie(request, name) {
    const header = request.headers.get("Cookie") || "";
    const pairs = header.split(";");
    for (const pair of pairs) {
        const index = pair.indexOf("=");
        if (index < 0) continue;
        const key = pair.slice(0, index).trim();
        if (key === name) return pair.slice(index + 1).trim();
    }
    return null;
}

function bytesToHex(bytes) {
    let hex = "";
    for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
    return hex;
}

function hexToBytes(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
}
