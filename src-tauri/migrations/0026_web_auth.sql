-- v2.33.1：本机 Web 端管理口令
--
-- 单行表（id 恒为 1），避免把口令哈希写进 settings JSON
-- （settings 会被前端整体回写，哈希可能被覆盖丢失）。
-- password_hash 使用 Argon2id 编码字符串，含 salt 与参数。
CREATE TABLE IF NOT EXISTS web_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
