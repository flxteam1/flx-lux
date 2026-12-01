import { runApi } from "../_shared/api.js";
import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";

export const onRequestGet = runApi("api/night-latest", async ({ request, env }) => {
    const notifyKey = typeof env.NIGHT_NOTIFY_KEY === "string" ? env.NIGHT_NOTIFY_KEY.trim() : "";
    const provided = request.headers.get("X-Night-Key") || "";
    const byKey = Boolean(notifyKey) && provided === notifyKey;
    if (!byKey) {
        const userId = await getSessionUser(request, env);
        if (!userId) return unauthorizedResponse();
    }
    if (!env.DB) return Response.json({ success: false, message: null }, { status: 503 });

    let row = null;
    try {
        row = await env.DB.prepare("SELECT day, summary, steps, created_at FROM night_log ORDER BY id DESC LIMIT 1").first();
    } catch {
        row = null;
    }
    if (!row) {
        return Response.json({ success: true, message: null }, { headers: { "Cache-Control": "no-store" } });
    }

    let steps = [];
    try { steps = JSON.parse(row.steps || "[]"); } catch { steps = []; }
    const actions = steps
        .filter(item => item && item.ok)
        .map(item => item.name)
        .filter((name, index, list) => list.indexOf(name) === index)
        .slice(0, 6);

    return Response.json({
        success: true,
        message: {
            day: row.day,
            summary: row.summary || "",
            createdAt: row.created_at,
            actions
        }
    }, { headers: { "Cache-Control": "no-store" } });
});
