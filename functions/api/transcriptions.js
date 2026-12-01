import {proxyToSiliconFlow} from "../_shared/siliconflow.js";
import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {jsonError, runApi} from "../_shared/api.js";

const ASR_MODEL = "@cf/openai/whisper-large-v3-turbo";
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export const onRequestPost = runApi("api/transcriptions", async (context, requestId) => {
    const {request, env} = context;
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();

    // 优先用 Workers AI（免费额度内），失败再回退到 SiliconFlow
    if (env.AI) {
        const contentType = request.headers.get("Content-Type") || "";
        if (contentType.includes("multipart/form-data")) {
            try {
                const form = await request.clone().formData();
                const file = form.get("file");
                if (file && typeof file.arrayBuffer === "function") {
                    const buffer = await file.arrayBuffer();
                    if (buffer.byteLength > MAX_AUDIO_BYTES) {
                        return jsonError(413, "音频文件过大（上限 10MB）", {request_id: requestId, stage: "asr"});
                    }
                    const result = await env.AI.run(ASR_MODEL, {
                        audio: [...new Uint8Array(buffer)]
                    });
                    const text = typeof result?.text === "string" ? result.text.trim() : "";
                    if (text) {
                        return Response.json({text}, {headers: {"Cache-Control": "no-store"}});
                    }
                }
            } catch (error) {
                console.error(JSON.stringify({
                    event: "asr_workers_ai_failed",
                    request_id: requestId,
                    message: String(error?.message || error)
                }));
            }
        }
    }

    return proxyToSiliconFlow(context, "/v1/audio/transcriptions", requestId);
});
