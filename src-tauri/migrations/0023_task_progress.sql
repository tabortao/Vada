-- ============================================================================
-- 0023_task_progress.sql：任务进度（v2.30.7）
--
-- - tasks.progress：0-100 的完成进度（任务详情「工作区」进度条读写）
-- - task_progress_logs：每天 / 每次记录的进展文本（「活动时间线」展示）
-- - 任务软删除时进展保留（恢复后仍可见）；任务物理删除时外键级联清理
-- ============================================================================

ALTER TABLE tasks ADD COLUMN progress INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS task_progress_logs (
    id          TEXT PRIMARY KEY,
    task_id     TEXT NOT NULL,
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_progress_logs_task
    ON task_progress_logs(task_id, created_at);
