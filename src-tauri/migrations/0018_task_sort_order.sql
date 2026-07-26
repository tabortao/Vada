-- v2.20.0：任务手动排序（学习滴答清单）
--
-- 设计：
-- - `sort_order` 默认 0（迁移后所有现存任务都为 0）
-- - list 查询改为 `ORDER BY sort_order ASC, created_at ASC`
--   （由 service::list 控制，与原 `is_favorite DESC, status, priority, due_date, created_at DESC` 解耦）
-- - 新建任务 sort_order = 同组 MAX(sort_order) + 1（同组 = 同 project_id，含都为 NULL 的收件箱）
-- - task_reorder 接收 `[{id, sort_order}, ...]` 整体重排（前端 computeTaskReorderItems 计算）
-- - 跨项目 move 时 reset sort_order = 目标组 MAX + 1（滴答清单行为）
--
-- 兼容性：
-- - ALTER TABLE ADD COLUMN 在 SQLite 上是元数据操作，已有数据 sort_order 全为 0
-- - 老任务查询 `ORDER BY sort_order ASC, created_at ASC` 保持稳定（同 0 按 created_at 升序）
--   （注意：原排序含 `created_at DESC`，v2.20.0 改为 ASC 配合手动排序为默认）
--
-- 索引：
-- - idx_tasks_sort_order：加速按分组 + 排序的列表查询
--   （project_id + inbox + deleted_at + sort_order 复合索引覆盖收件箱/项目/垃圾桶查询）

ALTER TABLE tasks ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_tasks_sort_order ON tasks(project_id, inbox, deleted_at, sort_order);
