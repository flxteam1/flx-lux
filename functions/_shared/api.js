const TRANSIENT_ERROR_PATTERN = /D1_ERROR|network connection lost|storage operation exceeded timeout|database is locked|internal error|fetch failed/i;

export function getRequestId(request) {
    const ray = request?.headers?.get?.("cf-ray");
    if (ray) return ray.slice(0, 40);
    return crypto.randomUUID();
}

export function jsonError(status, message, extra = {}) {
    return Response.json({
        error: {
            message: message,
            ...extra
        }
    }, {
        status: status,
        headers: {"Cache-Control": "no-store"}
    });
}

export function runApi(name, handler) {
    return async function apiHandler(context) {
        const requestId = getRequestId(context.request);
        try {
            return await handler(context, requestId);
        } catch (error) {
            console.error(JSON.stringify({
                event: "api_error",
                api: name,
                request_id: requestId,
                message: String(error?.message || error),
                stack: typeof error?.stack === "string" ? error.stack.slice(0, 2000) : undefined
            }));
            return jsonError(500, "服务器内部错误，请稍后重试；如持续出现请把请求编号发给管理员", {
                request_id: requestId,
                stage: name
            });
        }
    };
}

export async function retryTransient(fn, attempts = 2, delayMs = 120) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        try {
            return await fn(attempt);
        } catch (error) {
            lastError = error;
            const message = String(error?.message || "");
            const retryable = TRANSIENT_ERROR_PATTERN.test(message);
            if (attempt === attempts - 1 || !retryable) throw error;
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
    }
    throw lastError;
}
