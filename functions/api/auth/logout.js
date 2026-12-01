import {destroySession, clearSessionCookieHeader} from "../../_shared/auth.js";

export async function onRequestPost({request: request, env: env}) {
    await destroySession(request, env);
    return Response.json({
        ok: true
    }, {
        status: 200,
        headers: {
            "Set-Cookie": clearSessionCookieHeader()
        }
    });
}
