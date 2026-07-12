-- 0009 sub_tasks：子任务表
-- 每个任务可包含多个子任务，支持勾选完成、排序、提醒
-- 外键级联删除：任务删除时自动清理子任务

CREATE TABLE IF NOT EXISTS sub_tasks (
    id           TEXT PRIMARY KEY,
    task_id      TEXT NOT NULL,
    title        TEXT NOT NULL,
    is_completed INTEGER NOT NULL DEFAULT 0,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sub_tasks_task_id ON sub_tasks(task_id);