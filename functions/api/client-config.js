import { getSessionUser, unauthorizedResponse } from "../_shared/auth.js";
import { runApi } from "../_shared/api.js";
import { getClientConfig } from "../_shared/client-prompts.js";

export const onRequestGet = runApi("api/client-config", async ({ request, env }) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    return Response.json(getClientConfig(env), {
        headers: { "Cache-Control": "no-store" }
    });
});
