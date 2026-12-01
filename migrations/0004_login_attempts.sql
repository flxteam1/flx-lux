CREATE TABLE IF NOT EXISTS login_attempts (
    ip TEXT NOT NULL,
    username TEXT NOT NULL,
    attempted_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts (ip, attempted_at);
