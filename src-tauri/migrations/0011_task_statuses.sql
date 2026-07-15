-- ============================================================================
-- 0011_task_statuses.sql：任务状态字典（T-1071，v2.6.20）
--
-- 设计目标：
-- 1. 任务状态从 4 个硬编码 (todo/doing/done/cancelled) 升级为可自定义字典
-- 2. 用户可在「设置 → 任务状态」中增删改（名称 / 图标 / 颜色 / 顺序）
-- 3. 5 个默认状态（按用户要求）：
--    - 进行中 (doing)   ⏳  蓝   kind=active
--    - 短期   (short_term) 📋  灰  kind=active
--    - 长期   (long_term) 🤔  紫  kind=active
--    - 已完成 (done)     ✅  翠绿 kind=completed
--    - 已取消 (cancelled) 🚫  红  kind=cancelled
-- 4. 与老数据兼容：老 status='todo' 的任务映射到 'short_term'（UPDATE）
-- ============================================================================

CREATE TABLE IF NOT EXISTS task_statuses (
    id           TEXT PRIMARY KEY,
    value        TEXT NOT NULL UNIQUE,         -- 稳定标识（英文/拼音），task.status 外键对应
    label        TEXT NOT NULL,                -- 显示名（中文，可改）
    icon         TEXT,                          -- emoji 字符 或 "lucide:xxx" 命名空间
    color        TEXT NOT NULL,                -- 颜色 hex / rgb（结合 10 色 + 收件色调色板）
    kind         TEXT NOT NULL                  -- 状态类型：active / completed / cancelled
                  CHECK (kind IN ('active', 'completed', 'cancelled')),
    sort_order   INTEGER NOT NULL DEFAULT 0,    -- 显示顺序
    is_system    INTEGER NOT NULL DEFAULT 0,   -- 1 = 系统内置（不可删）
    created_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_statuses_sort
    ON task_statuses(sort_order);

-- 5 个默认状态（仅在表为空时插入 → 兼容老 DB 已有的自定义项）
-- v2.6.21（T-1072）：颜色升级为马卡龙色系（pastel，高明度低饱和度）
-- 老用户由 0012_task_statuses_macaron.sql 迁移到新色；新用户直接得到马卡龙色
-- v2.6.22（T-1073）：同步种子数据颜色为"淡淡"浅色系
INSERT OR IGNORE INTO task_statuses (id, value, label, icon, color, kind, sort_order, is_system, created_at)
VALUES
    ('ts_default_doing',     'doing',     '进行中', '⏳', '#D6EAF8', 'active',     0, 1, '2026-07-15T00:00:00Z'),
    ('ts_default_short',     'short_term', '短期',  '📋', '#EBE0F2', 'active',     1, 1, '2026-07-15T00:00:00Z'),
    ('ts_default_long',      'long_term',  '长期',  '🤔', '#FCE4EC', 'active',     2, 1, '2026-07-15T00:00:00Z'),
    ('ts_default_done',      'done',       '已完成','✅', '#D6F0E5', 'completed',  3, 1, '2026-07-15T00:00:00Z'),
    ('ts_default_cancelled', 'cancelled',  '已取消','🚫', '#FCE5D2', 'cancelled', 4, 1, '2026-07-15T00:00:00Z');

-- 老数据迁移：v2.6.19 及之前 task.status='todo'（待办）映射到 'short_term'（短期）
UPDATE tasks SET status = 'short_term' WHERE status = 'todo';
