CREATE TABLE IF NOT EXISTS cloudflare_ai_usage (
    period TEXT NOT NULL,
    resource TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (period, resource)
);

CREATE TABLE IF NOT EXISTS knowledge_search_index (
    knowledge_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    vectorized INTEGER NOT NULL DEFAULT 0,
    vector_hash TEXT,
    ai_search_item_id TEXT,
    ai_search_hash TEXT
);

CREATE INDEX IF NOT EXISTS knowledge_search_index_user_idx
    ON knowledge_search_index (user_id);
