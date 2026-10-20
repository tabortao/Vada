-- v2.6.23 T-1075：标签功能增强（icon / 二级 / 置顶 / 排序）
--
-- 触发原因：任务台需要支持「二级标签 + emoji 图标 + 5 色系下拉 + 置顶」，
--   现有 tags 表只有 (id, name, color, scope, created_at) 5 字段无法承载。
--
-- 方案：
-- 1. ALTER TABLE ADD COLUMN 新增 4 字段，全部 DEFAULT 兼容老数据
-- 2. 唯一约束重建：name 在「同一 parent_id 下」唯一（一级 / 不同父标签下可重名）
-- 3. 新增 2 个索引加速 list 排序 + 子查询
--
-- 影响范围：仅 tags 表（task_tags 不变）。

-- ============================================================
-- 1. 新增字段
-- ============================================================

-- emoji 字符串（如 "🏷️"），可空；老数据 NULL
ALTER TABLE tags ADD COLUMN icon TEXT;

-- 上级标签 id：二级标签指向一级标签；一级 = NULL
-- ON DELETE CASCADE：删一级时自动删二级
ALTER TABLE tags ADD COLUMN parent_id TEXT REFERENCES tags(id) ON DELETE CASCADE;

-- 同父标签下的拖拽顺序：默认 0
ALTER TABLE tags ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

-- 置顶标记：1 = 置顶（list 时排前）；默认 0
ALTER TABLE tags ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;

-- ============================================================
-- 2. 唯一约束重建
-- ============================================================
--
-- 老约束：idx_tags_name_scope(name, scope) → 同一 scope 下 name 唯一
-- 新约束：idx_tags_name_parent_scope(name, COALESCE(parent_id, ''), scope)
--   → 同一父标签下（COALESCE 处理 NULL = 一级标签）name 唯一
--   → 不同父标签下允许重名（如 #Work.编程 / #Life.编程）

DROP INDEX IF EXISTS idx_tags_name_scope;

CREATE UNIQUE INDEX idx_tags_name_parent_scope
  ON tags(name, COALESCE(parent_id, ''), scope);

-- ============================================================
-- 3. 性能索引
-- ============================================================

-- 二级标签查询加速
CREATE INDEX IF NOT EXISTS idx_tags_parent
  ON tags(parent_id);

-- 列表排序加速：置顶优先 + 同 sort_order 稳定
CREATE INDEX IF NOT EXISTS idx_tags_pinned_sort
  ON tags(pinned DESC, sort_order ASC, name ASC);
