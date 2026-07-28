-- v2.25.0：项目手动排序（侧边栏 + 项目页拖拽）
--
-- 设计：
-- - `sort_order` 默认 0（迁移后所有现存项目都为 0）
-- - list 排序改为 `status ASC, sort_order ASC, updated_at DESC`（service::list 控制）
--   - status ASC：active 优先于 archived（与原行为一致）
--   - sort_order ASC：用户手动排序
--   - updated_at DESC：sort_order 相同时按最近更新（兜底）
-- - 新建项目 sort_order = max(sort_order) + 1（追加在最后）
-- - project_reorder 接收 `[{id, sort_order}, ...]` 整体重排
--   - 仅对 active 项目重排（已归档项目保持原状，list 时排在 active 之后）
--
-- 兼容性：
-- - ALTER TABLE ADD COLUMN 在 SQLite 上是元数据操作，已有数据 sort_order 全为 0
-- - 老项目查询 `ORDER BY status ASC, sort_order ASC, updated_at DESC` 保持稳定
--   （同 0 按 updated_at 降序，原行为接近）
--
-- 索引：
-- - idx_projects_sort_order：加速按排序的列表查询
--   （status + sort_order 复合索引覆盖 active/archived + 排序）

ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_projects_sort_order ON projects(status, sort_order);
