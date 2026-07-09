-- ============================================================================
-- 0005_focus_project_nullable.sql：focus_sessions.project_id 改为可空（v2.0.0）
--
-- 需求：收件箱任务（无 project_id）也能启动专注计时。
-- 原 focus_sessions.project_id 为 NOT NULL，无法记录无项目的专注会话。
--
-- SQLite 不支持直接修改列约束（NOT NULL → NULL），需重建表。
-- ============================================================================

-- 1. 创建新表（project_id 可空，含 v1.5.0 暂停字段）
CREATE TABLE IF NOT EXISTS focus_sessions_new (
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

-- 2. 复制旧表数据
INSERT INTO focus_sessions_new (id, task_id, project_id, started_at, ended_at,
    duration_min, mode, interrupted, interrupt_reason, note,
    paused_at, paused_total_seconds)
SELECT id, task_id, project_id, started_at, ended_at,
    duration_min, mode, interrupted, interrupt_reason, note,
    paused_at, paused_total_seconds
FROM focus_sessions;

-- 3. 删除旧表 + 重命名新表
DROP TABLE focus_sessions;
ALTER TABLE focus_sessions_new RENAME TO focus_sessions;

-- 4. 重建索引
CREATE INDEX IF NOT EXISTS idx_focus_task    ON focus_sessions(task_id);
CREATE INDEX IF NOT EXISTS idx_focus_project ON focus_sessions(project_id);
