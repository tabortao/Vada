-- 0008 task_reminders：任务提醒表
-- 每个任务最多一条提醒（task_id UNIQUE），提醒时间精确到分钟
-- 外键级联删除：任务删除时自动清理对应提醒

CREATE TABLE IF NOT EXISTS task_reminders (
    id         TEXT PRIMARY KEY,
    task_id    TEXT NOT NULL UNIQUE,
    remind_at  TEXT NOT NULL,  -- ISO-8601 提醒时间
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_reminders_remind_at ON task_reminders(remind_at);