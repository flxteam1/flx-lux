CREATE TABLE IF NOT EXISTS conversation_deletions (
    user_id TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    deleted_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, conversation_id)
);
