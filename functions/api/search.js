import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {jsonError, runApi} from "../_shared/api.js";

export const onRequestPost = runApi("api/search", async ({request, env}, requestId) => {
    const userId = await getSessionUser(request, env);
    if (!userId) return unauthorizedResponse();
    if (!env.TAVILY_API_KEY) {
        return jsonError(503, "还没有配置联网搜索服务密钥", {request_id: requestId, stage: "config"});
    }
    let body;
    try {
        body = await request.json();
    } catch {
        return jsonError(400, "搜索请求格式无效", {request_id: requestId, stage: "request"});
    }
    const query = typeof body.query === "string" ? body.query.trim().slice(0, 400) : "";
    if (!query) {
        return jsonError(400, "请输入搜索内容", {request_id: requestId, stage: "request"});
    }
    try {
        const response = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.TAVILY_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                query: query,
                search_depth: "fast",
                max_results: 5,
                include_answer: false,
                topic: "general"
            })
        });
        const result = await response.json();
        if (!response.ok) {
            return jsonError(response.status, result.detail?.error || "搜索服务请求失败", {request_id: requestId, stage: "upstream"});
        }
        return Response.json({
            results: (result.results || []).map(({title: title, url: url, content: content, published_date: published_date}) => ({
                title: title,
                url: url,
                content: content,
                published_date: published_date
            }))
        });
    } catch (error) {
        console.error("Tavily search request failed:", error);
        return jsonError(502, "无法连接联网搜索服务", {request_id: requestId, stage: "upstream"});
    }
});
