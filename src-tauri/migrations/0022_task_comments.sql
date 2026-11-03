-- ============================================================================
-- 0022_task_comments.sql：任务评论（v2.30.0）
--
-- - task_comments：每个任务可有多条评论（纯文本，按 created_at 升序阅读）
-- - 任务软删除时评论保留（任务恢复后仍可见）
-- - 任务物理删除（task_purge）时外键级联清理评论
-- ============================================================================

CREATE TABLE IF NOT EXISTS task_comments (
    id          TEXT PRIMARY KEY,
    task_id     TEXT NOT NULL,
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_comments_task
    ON task_comments(task_id, created_at);
