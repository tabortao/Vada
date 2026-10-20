-- v2.11.0 T-3003：AI 记忆系统
--
-- 触发原因：AI 助理需要长期记忆用户偏好 / 习惯 / 常用项目背景，
--   每次对话开始时把相关记忆注入到 system prompt，提升个性化服务质量。
--
-- 设计要点：
-- - kind + key 唯一：同一「类别 + 标识」不可重复（upsert 语义）
-- - importance 0.0-1.0：重要度评分，影响自动注入排序
-- - enabled 0/1：禁用后不再自动注入（但保留数据）
-- - use_count + last_used_at：用于基于使用频率的衰减（v2.12+ 可扩展）
-- - tags：JSON 数组（轻量分类标签，便于前端过滤）
--
-- 数据来源：
-- - 'user'      用户手动添加
-- - 'ai'        AI 自动从对话中提取（v2.12+ 规划）
-- - 'system'    系统预设（开机引导时插入）
--
-- 影响范围：仅新增表，不影响其他表。

-- ============================================================
-- 1. 建表
-- ============================================================

CREATE TABLE ai_memories (
    -- UUID v4 主键
    id              TEXT PRIMARY KEY,

    -- 记忆类别
    --   'preference' 偏好（如 "咖啡因耐受度高" / "不喜欢被催"）
    --   'habit'      习惯（如 "周一开周会" / "下午 3 点散步"）
    --   'project'    项目背景（如 "Vada 用 Rust 开发"）
    --   'user_info'  用户信息（如 "在深圳工作" / "家里有 2 娃"）
    --   'custom'     自定义
    kind            TEXT NOT NULL,

    -- 短标识（同 kind 下唯一）：如 "user.timezone" / "project.vada_stack"
    key             TEXT NOT NULL,

    -- 记忆内容（人类可读，喂给 LLM 用）
    content         TEXT NOT NULL,

    -- 来源
    source          TEXT NOT NULL DEFAULT 'user',

    -- 重要度 0.0-1.0（默认 0.5）
    -- 自动注入时按 importance DESC, use_count DESC 排序
    importance      REAL NOT NULL DEFAULT 0.5,

    -- 是否启用（0=禁用，1=启用）；禁用时仍保留数据，但不自动注入
    enabled         INTEGER NOT NULL DEFAULT 1,

    -- 分类标签（JSON 数组），如 ["work", "morning"]
    tags            TEXT,

    -- 使用统计：自动注入成功后 +1
    use_count       INTEGER NOT NULL DEFAULT 0,

    -- 最近一次被注入到 system prompt 的时间（ISO-8601）
    last_used_at    TEXT,

    -- 创建时间（ISO-8601）
    created_at      TEXT NOT NULL,

    -- 更新时间（ISO-8601）
    updated_at      TEXT NOT NULL
);

-- ============================================================
-- 2. 唯一约束
-- ============================================================

-- 同一 kind 下 key 唯一（便于 upsert）
CREATE UNIQUE INDEX idx_ai_memories_kind_key
  ON ai_memories(kind, key);

-- ============================================================
-- 3. 性能索引
-- ============================================================

-- 自动注入查询：enabled = 1 + 按 importance DESC
CREATE INDEX idx_ai_memories_enabled_importance
  ON ai_memories(enabled, importance DESC);

-- 按 kind 过滤
CREATE INDEX idx_ai_memories_kind
  ON ai_memories(kind);
