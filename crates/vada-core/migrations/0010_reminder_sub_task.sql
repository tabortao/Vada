-- 0010 reminder_sub_task：task_reminders 表增加 sub_task_id 字段
-- 支持子任务提醒（sub_task_id 非空时表示子任务提醒）

ALTER TABLE task_reminders ADD COLUMN sub_task_id TEXT;