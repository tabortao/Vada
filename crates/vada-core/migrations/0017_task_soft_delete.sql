-- v2.18.0：任务软删除（垃圾桶功能）
--
-- 设计：
-- - `deleted_at IS NULL`  = 正常任务（默认）
-- - `deleted_at IS NOT NULL` = 已进垃圾桶（可恢复）
--
-- 行为变更：
-- - `task_delete` 从物理删除改为 UPDATE 设置 `deleted_at = now`（软删除）
-- - 新增 `task_purge`（永久删除，不可逆）
-- - 新增 `task_restore`（恢复软删除任务）
-- - 新增 `task_purge_all`（清空垃圾桶）
--
-- 兼容性：
-- - ALTER TABLE ADD COLUMN 在 SQLite 上是元数据操作，已有数据 deleted_at 全为 NULL
-- - 旧版 Vada 升级到 v2.18.0 后，所有现存任务保持可见（deleted_at IS NULL）
--
-- 索引：
-- - idx_tasks_deleted_at：加速垃圾桶列表查询（WHERE deleted_at IS NOT NULL）
-- - 所有正常视图查询追加 `deleted_at IS NULL` 过滤，索引让该过滤走 INDEX SCAN

ALTER TABLE tasks ADD COLUMN deleted_at TEXT;

CREATE INDEX IF NOT EXISTS idx_tasks_deleted_at ON tasks(deleted_at);
