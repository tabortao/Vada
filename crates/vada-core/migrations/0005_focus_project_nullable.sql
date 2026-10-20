-- ============================================================================
-- 0005_focus_project_nullable.sql：focus_sessions.project_id 改为可空（v2.2.6）
--
-- 根因：v2.0.0 已支持收件箱任务（project_id = NULL）启动专注，但 0001_init.sql
-- 中 focus_sessions.project_id 仍是 TEXT NOT NULL，导致插入收件箱任务专注记录时
-- 报错 "NOT NULL constraint failed: focus_sessions.project_id"。
--
-- SQLite 不支持 ALTER TABLE ... ALTER COLUMN ... DROP NOT NULL，
-- 因此使用「创建新表 → 复制数据 → 删除旧表 → 重命名」的方式重建表。
-- ============================================================================

-- 1) 创建新表，project_id 可空
CREATE TABLE focus_sessions_new (
    id                TEXT PRIMARY KEY,
    task_id           TEXT NOT NULL,
    project_id        TEXT,
    started_at        TEXT NOT NULL,
    ended_at          TEXT,
    duration_min      INTEGER NOT NULL DEFAULT 0,
    mode              TEXT,
    interrupted       INTEGER NOT NULL DEFAULT 0,
    interrupt_reason  TEXT,
    note              TEXT,
    paused_at         TEXT,
    paused_total_seconds INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (task_id)    REFERENCES tasks(id)    ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 2) 复制旧表数据
INSERT INTO focus_sessions_new (
    id, task_id, project_id, started_at, ended_at, duration_min,
    mode, interrupted, interrupt_reason, note, paused_at, paused_total_seconds
)
SELECT
    id, task_id, project_id, started_at, ended_at, duration_min,
    mode, interrupted, interrupt_reason, note, paused_at, paused_total_seconds
FROM focus_sessions;

-- 3) 删除旧表
DROP TABLE focus_sessions;

-- 4) 重命名新表
ALTER TABLE focus_sessions_new RENAME TO focus_sessions;

-- 5) 重建索引
CREATE INDEX IF NOT EXISTS idx_focus_task    ON focus_sessions(task_id);
CREATE INDEX IF NOT EXISTS idx_focus_project ON focus_sessions(project_id);
