async function tick(env) {
    try {
        const response = await fetch(env.TICK_URL, {
            method: "POST",
            headers: {
                "X-Cron-Key": env.CRON_KEY,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({source: "cron-worker", ts: Date.now()})
        });
        const text = await response.text();
        console.log(JSON.stringify({event: "tick", status: response.status, body: text.slice(0, 800)}));
        return {status: response.status, body: text.slice(0, 4000)};
    } catch (error) {
        console.error(JSON.stringify({event: "tick_failed", message: String(error?.message || error)}));
        return {error: String(error?.message || error)};
    }
}

async function night(env) {
    try {
        const response = await fetch(env.NIGHT_URL, {
            method: "POST",
            headers: {
                "X-Cron-Key": env.CRON_KEY,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({source: "cron-worker", ts: Date.now()})
        });
        const text = await response.text();
        console.log(JSON.stringify({event: "night", status: response.status, body: text.slice(0, 800)}));
        return {status: response.status, body: text.slice(0, 4000)};
    } catch (error) {
        console.error(JSON.stringify({event: "night_failed", message: String(error?.message || error)}));
        return {error: String(error?.message || error)};
    }
}

export default {
    async scheduled(controller, env, ctx) {
        if (controller.cron === "0 16 * * *") {
            ctx.waitUntil(night(env));
            return;
        }
        ctx.waitUntil(tick(env));
    },
    async fetch(request, env) {
        if (request.headers.get("X-Cron-Key") !== env.CRON_KEY) {
            return new Response("forbidden", {status: 403});
        }
        return Response.json(await tick(env));
    }
};
