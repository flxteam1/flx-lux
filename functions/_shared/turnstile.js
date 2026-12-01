export async function verifyTurnstile(request, env, token) {
    const secret = env.TURNSTILE_SECRET_KEY;
    if (!secret) return {ok: true, skipped: true};
    if (typeof token !== "string" || !token.trim()) {
        return {ok: false, message: "请先完成人机验证"};
    }
    const formData = new FormData();
    formData.append("secret", secret);
    formData.append("response", token.trim().slice(0, 4096));
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) formData.append("remoteip", ip);
    try {
        const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
            method: "POST",
            body: formData
        });
        const result = await response.json().catch(() => null);
        if (result && result.success === true) return {ok: true};
        console.warn("Turnstile 验证未通过:", result?.["error-codes"]);
        return {ok: false, message: "人机验证未通过，请重试"};
    } catch (error) {
        console.error("Turnstile 验证请求失败:", error);
        return {ok: false, message: "人机验证服务暂时不可用，请稍后重试"};
    }
}
