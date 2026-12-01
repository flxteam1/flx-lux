import {runApi} from "../_shared/api.js";

async function digest(text) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
    return diff === 0;
}

function stateStatement(db, key, value, now) {
    return db.prepare(`INSERT INTO cron_state (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
        .bind(key, value, now);
}

export const onRequestPost = runApi("api/heartbeat", async ({request, env}) => {
    const expected = typeof env.HEARTBEAT_KEY === "string" ? env.HEARTBEAT_KEY.trim() : "";
    if (!expected) return Response.json({success: false, error: "未配置 HEARTBEAT_KEY"}, {status: 503});
    const provided = request.headers.get("X-Heartbeat-Key") || "";
    if (!provided) return Response.json({success: false, error: "未授权"}, {status: 401});
    if (!constantTimeEqual(await digest(provided), await digest(expected))) {
        return Response.json({success: false, error: "未授权"}, {status: 401});
    }

    const db = env.DB;
    if (!db) return Response.json({success: false, error: "未配置 DB 绑定"}, {status: 503});

    let payload = {};
    try {
        payload = await request.json();
    } catch {
        payload = {};
    }
    const now = Date.now();
    const info = JSON.stringify({
        host: typeof payload?.host === "string" ? payload.host.slice(0, 80) : "",
        disk_percent: Number(payload?.disk_percent) || 0,
        mem: typeof payload?.mem === "string" ? payload.mem.slice(0, 80) : "",
        failed_services: Number(payload?.failed_services) || 0,
        uptime: typeof payload?.uptime === "string" ? payload.uptime.slice(0, 120) : "",
        received_at: new Date(now).toISOString()
    }).slice(0, 1500);

    await db.batch([
        stateStatement(db, "last_heartbeat_at", String(now), now),
        stateStatement(db, "heartbeat_info", info, now)
    ]);

    return Response.json({success: true, server_time: new Date(now).toISOString()});
});
