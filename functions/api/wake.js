import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";
import { runApi } from "../_shared/api.js";

const KEY_REQUEST = "wake_request";
const KEY_STATUS = "wake_status";
const KEY_DETAIL = "wake_detail";
const KEY_UPDATED = "wake_updated";
const ALL_KEYS = [KEY_REQUEST, KEY_STATUS, KEY_DETAIL, KEY_UPDATED];
const WAIT_MS = 15000;
const POLL_STEP_MS = 2000;
const INFLIGHT_MS = 5 * 60 * 1000;
const STALE_MS = 6 * 60 * 1000;

function json(data, status = 200) {
    return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function digest(text) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
    return diff === 0;
}

async function isAgent(request, env) {
    const expected = typeof env.HEARTBEAT_KEY === "string" ? env.HEARTBEAT_KEY.trim() : "";
    const provided = request.headers.get("X-Heartbeat-Key") || "";
    if (!expected || !provided) return false;
    return safeEqual(await digest(provided), await digest(expected));
}

function stateStatement(db, key, value, now) {
    return db.prepare(`INSERT INTO cron_state (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
        .bind(key, value, now);
}

async function readState(db) {
    const placeholders = ALL_KEYS.map(() => "?").join(",");
    const rows = await db.prepare(`SELECT key, value FROM cron_state WHERE key IN (${placeholders})`)
        .bind(...ALL_KEYS)
        .all();
    const state = { status: "", detail: "", request: "", updated: 0 };
    for (const row of rows.results || []) {
        if (row.key === KEY_REQUEST) state.request = row.value || "";
        else if (row.key === KEY_STATUS) state.status = row.value || "";
        else if (row.key === KEY_DETAIL) state.detail = row.value || "";
        else if (row.key === KEY_UPDATED) state.updated = Number.parseInt(row.value || "0", 10) || 0;
    }
    return state;
}

async function agentPoll(db) {
    const state = await readState(db);
    const now = Date.now();
    if (!state.request) return { wake: false };
    const claimed = state.status === "running" && now - state.updated < STALE_MS;
    if (claimed) {
        if (now - state.updated > STALE_MS / 2) {
            await stateStatement(db, KEY_UPDATED, String(now), now).run();
            return { wake: true };
        }
        return { wake: false };
    }
    await db.batch([
        stateStatement(db, KEY_STATUS, "running", now),
        stateStatement(db, KEY_UPDATED, String(now), now)
    ]);
    return { wake: true };
}

async function agentDone(db, payload) {
    const now = Date.now();
    const ok = payload?.ok === true;
    const detail = typeof payload?.detail === "string" ? payload.detail.slice(0, 900) : "";
    await db.batch([
        stateStatement(db, KEY_STATUS, ok ? "ready" : "failed", now),
        stateStatement(db, KEY_DETAIL, detail, now),
        stateStatement(db, KEY_UPDATED, String(now), now),
        stateStatement(db, KEY_REQUEST, "", now)
    ]);
    return { ok: true };
}

function describe(state) {
    if (state.status === "ready") return { status: "ready", detail: state.detail || "PC_READY" };
    if (state.status === "failed") return { status: "failed", detail: state.detail || "电脑在 4 分钟内没有上线" };
    return {
        status: "pending",
        detail: state.detail || "服务器已收到唤醒指令，正在发开机包并等电脑上线，最多约 4 分钟"
    };
}

export const onRequestPost = runApi("api/wake", async ({ request, env }) => {
    const db = env.DB;
    if (!db) return json({ error: "未配置 DB 绑定" }, 503);

    let payload = {};
    try {
        payload = await request.json();
    } catch {
        payload = {};
    }

    if (await isAgent(request, env)) {
        const action = String(payload?.action || "poll");
        if (action === "done") return json(await agentDone(db, payload));
        return json(await agentPoll(db));
    }

    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    const now = Date.now();
    const state = await readState(db);
    const inFlight = (state.status === "pending" || state.status === "running") && now - state.updated < INFLIGHT_MS;
    if (!inFlight) {
        await db.batch([
            stateStatement(db, KEY_REQUEST, String(now), now),
            stateStatement(db, KEY_STATUS, "pending", now),
            stateStatement(db, KEY_DETAIL, "", now),
            stateStatement(db, KEY_UPDATED, String(now), now)
        ]);
    }

    const deadline = Date.now() + WAIT_MS;
    let latest = await readState(db);
    while (latest.status !== "ready" && latest.status !== "failed" && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, POLL_STEP_MS));
        latest = await readState(db);
    }
    const result = describe(latest);
    return json({ ...result, requested_at: new Date(now).toISOString() });
});
