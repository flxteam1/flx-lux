import {retryTransient} from "./api.js";

const BUILT_IN_KNOWLEDGE_ID_PREFIX = "builtin-flx-identity-";
const BUILT_IN_KNOWLEDGE_TITLE = "洛曦的身份";
const BUILT_IN_KNOWLEDGE_CONTENT = "洛曦（LUX）由 FLX 团队创造。";
const MAX_CONTEXT_ITEMS = 4;
const MAX_CONTEXT_LENGTH = 2400;
const MAX_INDEXED_KNOWLEDGE = 256;
const MAX_INDEX_UPDATES_PER_QUERY = 5;
const MAX_VECTOR_SEARCHES_PER_MONTH = 3000;
const MAX_AI_SEARCH_QUERIES_PER_MONTH = 800;
const MAX_AI_SEARCH_INGEST_BYTES_PER_MONTH = 250000;
const AI_SEARCH_INSTANCE_ID = "flx-lux-memory";
const EMBEDDING_MODEL = "@cf/qwen/qwen3-embedding-0.6b";
const VECTOR_DIMENSIONS = 1024;

const builtInEnsured = new Set();

// 只有用户明确在做「回忆」时才自动注入知识库上下文。
// 之前是每条消息都同步跑 D1 + embedding + Vectorize + AI Search，首字因此被拖慢 1-3 秒。
const MEMORY_CUE_PATTERN = /(记得|记不住|忘了|忘记|说过|提过|上次|上回|之前聊|以前说|我喜欢|我不喜欢|我习惯|偏好|称呼|叫我|名字|生日|提醒我|关于我|我是谁|我住在)/;
const SEMANTIC_VECTOR_TIMEOUT_MS = 3000;
const SEMANTIC_AI_SEARCH_TIMEOUT_MS = 2500;

function withTimeout(promise, ms, label) {
    return Promise.race([
        promise,
        new Promise((resolve, reject) => {
            setTimeout(() => reject(new Error(`${label}超时（${ms}ms）`)), ms);
        })
    ]);
}

// 按整条拼接，超长时整条丢弃，避免把某条知识截成半句误导模型
function joinContextEntries(results) {
    const parts = [];
    let used = 0;
    for (const item of results) {
        const title = String(item?.title || "").trim();
        const content = String(item?.content || "").trim();
        if (!content) continue;
        const line = `【${title}】${content}`;
        if (used + line.length + 1 > MAX_CONTEXT_LENGTH) break;
        parts.push(line);
        used += line.length + 1;
    }
    return parts.join("\n");
}

export async function ensureBuiltInKnowledge(db, userId) {
    const cacheKey = `${userId}:${BUILT_IN_KNOWLEDGE_TITLE}`;
    if (builtInEnsured.has(cacheKey)) return;
    const now = Date.now();
    await retryTransient(() => db.prepare(
        "INSERT OR IGNORE INTO knowledge (id, user_id, title, content, source, created_at, updated_at) VALUES (?, ?, ?, ?, 'builtin', ?, ?)"
    ).bind(`${BUILT_IN_KNOWLEDGE_ID_PREFIX}${userId}`, userId, BUILT_IN_KNOWLEDGE_TITLE, BUILT_IN_KNOWLEDGE_CONTENT, now, now).run());
    builtInEnsured.add(cacheKey);
}

export async function getKnowledgeContext(db, userId, env, query = "", waitUntil = null) {
    const cleanQuery = typeof query === "string" ? query.trim() : "";
    // 快速路径：不是回忆类提问就完全不碰知识库，直接让模型开始生成。
    // 需要记忆时模型仍可调用 knowledge_search 工具按需检索。
    if (!cleanQuery || !MEMORY_CUE_PATTERN.test(cleanQuery)) return "";
    try {
        await ensureBuiltInKnowledge(db, userId);
        const results = await searchKnowledgeEntries(db, env, userId, cleanQuery, MAX_CONTEXT_ITEMS, waitUntil);
        return joinContextEntries(results);
    } catch (error) {
        console.error("知识库上下文读取失败，本次请求跳过知识注入:", error);
        return "";
    }
}

export async function searchKnowledgeEntries(db, env, userId, query, limit = 20, waitUntil = null) {
    const cleanQuery = typeof query === "string" ? query.trim().slice(0, 400) : "";
    let entries = [];
    try {
        const indexedRows = await retryTransient(() => db.prepare(
            "SELECT id, title, content, source, created_at AS createdAt, updated_at AS updatedAt FROM knowledge WHERE user_id = ? ORDER BY CASE WHEN source = 'builtin' THEN 0 ELSE 1 END, updated_at DESC LIMIT ?"
        ).bind(userId, MAX_INDEXED_KNOWLEDGE).all());
        entries = indexedRows.results || [];
    } catch (error) {
        console.error("知识库条目读取失败:", error);
        return [];
    }
    if (cleanQuery) {
        const waitForCompletion = !waitUntil;
        const backfill = () => backfillKnowledgeIndexes(db, env, userId, entries, waitForCompletion);
        if (waitUntil) {
            waitUntil(backfill().catch(error => console.error("知识库后台索引失败:", error)));
        } else {
            await backfill();
        }
    }

    const semanticResults = cleanQuery
        ? await Promise.allSettled([
            searchVectorize(db, env, userId, cleanQuery),
            searchAiSearch(db, env, userId, cleanQuery)
        ])
        : [];
    semanticResults.forEach(result => {
        if (result.status === "rejected") console.error("知识库语义搜索失败:", result.reason);
    });
    const semanticIds = semanticResults.map(result => result.status === "fulfilled" ? result.value : []);
    const rankedIds = [...new Set(semanticIds.flat())];
    let exactEntries = [];
    if (cleanQuery) {
        try {
            const exactRows = await retryTransient(() => db.prepare(
                "SELECT id, title, content, source, created_at AS createdAt, updated_at AS updatedAt FROM knowledge WHERE user_id = ? AND (title LIKE ? OR content LIKE ?) ORDER BY CASE WHEN source = 'builtin' THEN 0 ELSE 1 END, updated_at DESC LIMIT ?"
            ).bind(userId, `%${cleanQuery.slice(0, 200)}%`, `%${cleanQuery.slice(0, 200)}%`, limit).all());
            exactEntries = exactRows.results || [];
        } catch (error) {
            console.error("知识库精确匹配失败，本次仅返回语义与全量结果:", error);
        }
    }
    const orderedEntries = new Map(entries.map(entry => [entry.id, entry]));
    exactEntries.forEach(entry => orderedEntries.set(entry.id, entry));
    const selected = rankedIds.map(id => orderedEntries.get(id)).filter(Boolean);
    exactEntries.forEach(entry => {
        if (!selected.some(item => item.id === entry.id)) selected.push(entry);
    });
    entries.forEach(entry => {
        if (entry.source === "builtin" && !selected.some(item => item.id === entry.id)) selected.unshift(entry);
    });
    if (selected.length < limit) {
        entries.forEach(entry => {
            if (selected.length < limit && !selected.some(item => item.id === entry.id)) selected.push(entry);
        });
    }
    return selected.slice(0, limit);
}

async function backfillKnowledgeIndexes(db, env, userId, entries, waitForCompletion) {
    let indexedById = new Map;
    try {
        const indexRows = await retryTransient(() => db.prepare(
            "SELECT knowledge_id AS knowledgeId, vector_hash AS vectorHash, ai_search_hash AS aiSearchHash FROM knowledge_search_index WHERE user_id = ?"
        ).bind(userId).all());
        indexedById = new Map((indexRows.results || []).map(row => [row.knowledgeId, row]));
    } catch (error) {
        console.error("知识库索引状态读取失败:", error);
    }
    const pending = [];
    for (const entry of entries) {
        const contentHash = await hashText(`# ${entry.title}\n\n${entry.content}`);
        const indexed = indexedById.get(entry.id);
        const needsVector = env.AI && env.VECTORIZE && indexed?.vectorHash !== contentHash;
        const needsAiSearch = isAiSearchConfigured(env) && indexed?.aiSearchHash !== contentHash;
        if (needsVector || needsAiSearch) pending.push(entry);
    }
    // 顺序执行，避免同时触发大量 D1 / AI / Vectorize 调用
    for (const entry of pending.slice(0, MAX_INDEX_UPDATES_PER_QUERY)) {
        try {
            await indexKnowledgeEntry(db, env, userId, entry, {waitForCompletion});
        } catch (error) {
            console.error("知识库索引同步失败:", error);
        }
    }
}

export async function indexKnowledgeEntry(db, env, userId, entry, options = {}) {
    const waitForCompletion = options.waitForCompletion !== false;
    const content = `# ${entry.title}\n\n${entry.content}`;
    const contentHash = await hashText(content);
    const userScope = await getUserScopeId(userId);
    const indexed = await retryTransient(() => db.prepare(
        "SELECT vector_hash AS vectorHash, ai_search_hash AS aiSearchHash, ai_search_item_id AS aiSearchItemId FROM knowledge_search_index WHERE knowledge_id = ? AND user_id = ?"
    ).bind(entry.id, userId).first());
    const result = {vectorized: false, aiSearchIndexed: false};

    if (env.AI && env.VECTORIZE && indexed?.vectorHash !== contentHash) {
        const vectorCount = await db.prepare(
            "SELECT COUNT(*) AS count FROM knowledge_search_index WHERE vectorized = 1"
        ).first();
        if (indexed?.vectorHash || Number(vectorCount?.count || 0) < MAX_INDEXED_KNOWLEDGE) {
            try {
                const embedding = await createEmbedding(env, content);
                await env.VECTORIZE.upsert([{
                    id: `k-${entry.id}`,
                    namespace: userScope,
                    values: embedding,
                    metadata: {title: entry.title.slice(0, 120)}
                }]);
                await db.prepare(
                    "INSERT INTO knowledge_search_index (knowledge_id, user_id, content_hash, vectorized, vector_hash) VALUES (?, ?, ?, 1, ?) ON CONFLICT(knowledge_id) DO UPDATE SET user_id = excluded.user_id, content_hash = excluded.content_hash, vectorized = 1, vector_hash = excluded.vector_hash"
                ).bind(entry.id, userId, contentHash, contentHash).run();
                result.vectorized = true;
            } catch (error) {
                console.error("Vectorize 知识条目索引失败:", error);
            }
        }
    }

    if (isAiSearchConfigured(env) && indexed?.aiSearchHash !== contentHash) {
        const contentBytes = new TextEncoder().encode(content).byteLength;
        if (await reserveUsage(db, "ai_search_ingest_bytes", contentBytes, MAX_AI_SEARCH_INGEST_BYTES_PER_MONTH)) {
            try {
                await ensureAiSearchInstance(env);
                const formData = new FormData();
                formData.append("file", new Blob([content], {type: "text/markdown"}), `knowledge-${entry.id}.md`);
                formData.append("metadata", JSON.stringify({
                    owner: userScope,
                    knowledge_id: entry.id.slice(0, 64)
                }));
                if (waitForCompletion) formData.append("wait_for_completion", "true");
                const item = await aiSearchRequest(env, "/items", {method: "POST", body: formData});
                await db.prepare(
                    "INSERT INTO knowledge_search_index (knowledge_id, user_id, content_hash, ai_search_item_id, ai_search_hash) VALUES (?, ?, ?, ?, ?) ON CONFLICT(knowledge_id) DO UPDATE SET user_id = excluded.user_id, content_hash = excluded.content_hash, ai_search_item_id = excluded.ai_search_item_id, ai_search_hash = excluded.ai_search_hash"
                ).bind(entry.id, userId, contentHash, item.id, contentHash).run();
                result.aiSearchIndexed = true;
                if (indexed?.aiSearchItemId && indexed.aiSearchItemId !== item.id) {
                    try {
                        await aiSearchRequest(env, `/items/${encodeURIComponent(indexed.aiSearchItemId)}`, {method: "DELETE"});
                    } catch (error) {
                        console.error("清理旧 AI Search 知识条目失败:", error);
                    }
                }
            } catch (error) {
                console.error("AI Search 知识条目索引失败:", error);
            }
        } else {
            console.warn("AI Search 本月索引额度已达应用安全上限，已保留 D1 知识库。");
        }
    }
    return result;
}

export async function deleteKnowledgeIndex(db, env, userId, knowledgeId) {
    const indexed = await db.prepare(
        "SELECT ai_search_item_id AS aiSearchItemId, vector_hash AS vectorHash FROM knowledge_search_index WHERE knowledge_id = ? AND user_id = ?"
    ).bind(knowledgeId, userId).first();
    if (!indexed) return;
    if (indexed.vectorHash && env.VECTORIZE) {
        await env.VECTORIZE.deleteByIds([`k-${knowledgeId}`]);
    }
    if (indexed.aiSearchItemId) {
        if (!isAiSearchConfigured(env)) {
            throw new Error("AI Search 凭据未配置，无法安全删除云端知识条目");
        }
        await aiSearchRequest(env, `/items/${encodeURIComponent(indexed.aiSearchItemId)}`, {method: "DELETE"});
    }
    await db.prepare(
        "DELETE FROM knowledge_search_index WHERE knowledge_id = ? AND user_id = ?"
    ).bind(knowledgeId, userId).run();
}

async function searchVectorize(db, env, userId, query) {
    if (!env.AI || !env.VECTORIZE) return [];
    if (!await reserveUsage(db, "vectorize_queries", 1, MAX_VECTOR_SEARCHES_PER_MONTH)) {
        console.warn("Vectorize 本月查询额度已达应用安全上限，改用 D1 知识库搜索。");
        return [];
    }
    const embedding = await createEmbedding(env, query);
    const result = await env.VECTORIZE.query(embedding, {
        namespace: await getUserScopeId(userId),
        topK: 8,
        returnMetadata: "none"
    });
    return (result.matches || [])
        .filter(match => Number(match.score) >= 0.4)
        .map(match => String(match.id).replace(/^k-/, ""));
}

async function searchAiSearch(db, env, userId, query) {
    if (!isAiSearchConfigured(env)) return [];
    if (!await reserveUsage(db, "ai_search_queries", 1, MAX_AI_SEARCH_QUERIES_PER_MONTH)) {
        console.warn("AI Search 本月查询额度已达应用安全上限，改用 D1 知识库搜索。");
        return [];
    }
    const userScope = await getUserScopeId(userId);
    const result = await aiSearchRequest(env, "/search", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
            messages: [{role: "user", content: query}],
            ai_search_options: {
                retrieval: {
                    max_num_results: 8,
                    filters: {owner: userScope}
                }
            }
        })
    });
    return (result.chunks || [])
        .map(chunk => {
            const metadataId = chunk.item?.metadata?.knowledge_id;
            if (typeof metadataId === "string") return metadataId;
            const key = chunk.item?.key;
            return typeof key === "string" && key.startsWith("knowledge-") && key.endsWith(".md")
                ? key.slice("knowledge-".length, -".md".length)
                : null;
        })
        .filter(id => typeof id === "string");
}

async function createEmbedding(env, text) {
    const result = await env.AI.run(EMBEDDING_MODEL, {text: [text.slice(0, 6000)]}, {
        gateway: {
            id: "default",
            collectLog: false
        }
    });
    const vector = result?.data?.[0];
    if (!Array.isArray(vector) || vector.length !== VECTOR_DIMENSIONS || vector.some(value => !Number.isFinite(value))) {
        throw new Error("Workers AI 返回了无效的知识库向量");
    }
    return vector;
}

function isAiSearchConfigured(env) {
    return typeof env.AI_SEARCH_API_TOKEN === "string"
        && env.AI_SEARCH_API_TOKEN.length > 0
        && typeof env.CLOUDFLARE_ACCOUNT_ID === "string"
        && env.CLOUDFLARE_ACCOUNT_ID.length > 0;
}

function aiSearchUrl(env, path = "") {
    if (!isAiSearchConfigured(env)) {
        throw new Error("AI Search API 凭据或 Cloudflare 账户 ID 未配置");
    }
    const accountId = encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID);
    return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai-search/namespaces/default/instances/${AI_SEARCH_INSTANCE_ID}${path}`;
}

async function aiSearchRequest(env, path, init) {
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", `Bearer ${env.AI_SEARCH_API_TOKEN}`);
    const response = await fetch(aiSearchUrl(env, path), {...init, headers});
    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new Error(`AI Search API 返回了无效响应（HTTP ${response.status}）`);
    }
    if (!response.ok || payload.success !== true) {
        const message = Array.isArray(payload.errors)
            ? payload.errors.map(error => error.message).filter(Boolean).join("; ")
            : "";
        throw new Error(`AI Search API 请求失败（HTTP ${response.status}${message ? `: ${message}` : ""}）`);
    }
    return payload.result;
}

async function ensureAiSearchInstance(env) {
    const instancesPath = `/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/ai-search/namespaces/default/instances`;
    const baseUrl = "https://api.cloudflare.com/client/v4";
    const headers = new Headers();
    headers.set("Authorization", `Bearer ${env.AI_SEARCH_API_TOKEN}`);
    const existing = await fetch(`${baseUrl}${instancesPath}/${AI_SEARCH_INSTANCE_ID}`, {headers});
    if (existing.ok) {
        await existing.body?.cancel();
        return;
    }
    await existing.body?.cancel();
    if (existing.status !== 404) {
        throw new Error(`读取 AI Search 实例失败（HTTP ${existing.status}）`);
    }
    try {
        await cloudflareApiRequest(env, instancesPath, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                id: AI_SEARCH_INSTANCE_ID,
                embedding_model: "@cf/baai/bge-m3",
                index_method: {vector: true, keyword: true},
                chunk_size: 400,
                chunk_overlap: 0,
                cache: false,
                custom_metadata: [
                    {field_name: "owner", data_type: "text"},
                    {field_name: "knowledge_id", data_type: "text"}
                ]
            })
        });
    } catch (error) {
        const verify = await fetch(`${baseUrl}${instancesPath}/${AI_SEARCH_INSTANCE_ID}`, {headers});
        await verify.body?.cancel();
        if (verify.ok) return;
        throw error;
    }
}

async function cloudflareApiRequest(env, path, init) {
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", `Bearer ${env.AI_SEARCH_API_TOKEN}`);
    const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {...init, headers});
    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new Error(`Cloudflare API 返回了无效响应（HTTP ${response.status}）`);
    }
    if (!response.ok || payload.success !== true) {
        const message = Array.isArray(payload.errors)
            ? payload.errors.map(error => error.message).filter(Boolean).join("; ")
            : "";
        throw new Error(`Cloudflare API 请求失败（HTTP ${response.status}${message ? `: ${message}` : ""}）`);
    }
    return payload.result;
}

async function reserveUsage(db, resource, amount, limit) {
    const period = new Date().toISOString().slice(0, 7);
    const result = await db.prepare(
        "INSERT INTO cloudflare_ai_usage (period, resource, count) VALUES (?, ?, ?) ON CONFLICT(period, resource) DO UPDATE SET count = cloudflare_ai_usage.count + excluded.count WHERE cloudflare_ai_usage.count + excluded.count <= ? RETURNING count"
    ).bind(period, resource, amount, limit).first();
    return !!result;
}

async function hashText(value) {
    const data = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function getUserScopeId(userId) {
    return (await hashText(userId)).slice(0, 40);
}
