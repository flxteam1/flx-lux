import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

const MODELS = [ "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.2-3b-instruct" ];

export const onRequestPost = runApi("api/quick-text", async ({request, env}, requestId) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    if (!env.AI) {
        return Response.json({error: {message: "Workers AI 未配置"}}, {status: 503});
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({error: {message: "请求格式错误"}}, {status: 400});
    }

    let systemPrompt;
    let userPrompt;
    let maxTokens;
    let temperature;
    if (body?.task === "title" && typeof body.excerpt === "string" && body.excerpt.trim()) {
        systemPrompt = "为这段对话生成一个简短中文标题。只返回标题本身，不超过12个汉字，不要标点、引号或解释。";
        userPrompt = body.excerpt.slice(0, 700);
        maxTokens = 40;
        temperature = 0.3;
    } else if (body?.task === "starters") {
        const cleanList = (value, limit) => Array.isArray(value)
            ? value.filter(item => typeof item === "string" && item.trim()).slice(0, limit).map(item => item.trim().slice(0, 48))
            : [];
        const recentTopics = cleanList(body.recentTopics, 6);
        const interests = cleanList(body.interests, 10);
        systemPrompt = '生成2条新对话的开场建议，要贴合用户真正感兴趣的内容：至少1条直接来自 interests（用户知识库和近期对话反映出的兴趣），另1条可以延伸到相邻领域；interests为空时自由发挥。读起来像真人随手输入的，两条方向彼此不同，内容具体有趣。label是2-6字口语短标题，prompt是第一人称的一句话。只返回JSON数组：[{"label":"...","prompt":"..."}]。';
        userPrompt = JSON.stringify({variation: crypto.randomUUID(), recentTopics, interests});
        maxTokens = 220;
        temperature = 0.85;
    } else {
        return Response.json({error: {message: "请求参数无效"}}, {status: 400});
    }

    try {
        let content;
        let lastError;
        for (const model of MODELS) {
            try {
                const result = await env.AI.run(model, {
                    messages: [
                        {role: "system", content: systemPrompt},
                        {role: "user", content: userPrompt}
                    ],
                    max_tokens: maxTokens,
                    temperature,
                    stream: false
                });
                content = typeof result?.response === "string"
                    ? result.response
                    : result?.choices?.[0]?.message?.content;
                if (typeof content === "string" && content.trim()) break;
            } catch (error) {
                lastError = error;
                console.warn(`[${requestId}] Workers AI 模型 ${model} 生成失败，尝试下一个:`, error);
            }
        }
        if (typeof content !== "string" || !content.trim()) {
            throw lastError || new Error("Workers AI 未返回文本");
        }
        return Response.json({content: content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim()});
    } catch (error) {
        console.error(`[${requestId}] Workers AI quick text generation failed:`, error);
        return Response.json({error: {message: "Workers AI 暂时无法生成内容，请稍后重试"}}, {status: 502});
    }
});
