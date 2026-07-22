-- v2.11.0 T-3005：AI 多对话历史
--
-- 触发原因：AI 助理当前是单会话（内存 messages 数组），刷新即丢失；
--   无法在多个话题之间切换。需要像 chatGPT / claude 那样有"会话列表 + 历史持久化"。
--
-- 设计要点：
-- - ai_conversations：一行 = 一个对话
--   - title：用户命名或取首条 user 消息前 20 字
--   - system_snapshot：创建时的 soul+memory+skill 快照（v2.12+ 复现/审计用）
--   - archived：软删除（前端侧边栏不显示，但数据保留）
-- - ai_messages：一行 = 一条消息
--   - role：user | assistant | system | tool
--   - tool_calls：JSON 字符串（仅 assistant 含 tool call 时）
--   - tool_call_id：仅 tool 消息需要
--   - conversation_id FK → ai_conversations.id，ON DELETE CASCADE
-- - 索引：
--   - (conversation_id, created_at)：按会话加载历史（核心查询）
--   - updated_at DESC：按会话"最近活跃"排序
--
-- 上下文压缩策略（v2.12+）：
-- - 当 history 消息数 > 20 时，把最早 10 条合并为一个 [历史摘要] 消息
-- - 删除最早 10 条原始消息
-- - 摘要由 LLM 调一次生成，存入 ai_messages（role=system, content="[历史摘要] ..."）

-- ============================================================
-- 1. 对话表
-- ============================================================

CREATE TABLE ai_conversations (
    -- UUID v4 主键
    id                  TEXT PRIMARY KEY,

    -- 会话标题（≤ 100 字）
    -- 用户可手动重命名；新建时取首条 user 消息前 20 字
    title               TEXT NOT NULL,

    -- 系统快照（创建时的 soul+memory+skill 拼装结果）
    -- v2.12+ 用于"复现"：把对话原样喂回去
    system_snapshot     TEXT,

    -- 关联的 AI 供应商名（默认 "default"）
    -- 用于多供应商场景下区分对话归属
    provider            TEXT NOT NULL DEFAULT 'default',

    -- 是否归档：1=归档，0=正常
    archived            INTEGER NOT NULL DEFAULT 0,

    -- 创建时间（ISO-8601）
    created_at          TEXT NOT NULL,

    -- 更新时间（ISO-8601）
    updated_at          TEXT NOT NULL
);

-- ============================================================
-- 2. 消息表
-- ============================================================

CREATE TABLE ai_messages (
    -- UUID v4 主键
    id                  TEXT PRIMARY KEY,

    -- 所属会话（FK → ai_conversations.id，删会话时级联）
    conversation_id     TEXT NOT NULL,

    -- 角色：user / assistant / system / tool
    role                TEXT NOT NULL,

    -- 消息内容
    content             TEXT NOT NULL,

    -- 工具调用（JSON 字符串，仅 assistant 含 tool_call 时有值）
    -- 示例：[{"id":"call_001","type":"function","function":{"name":"list_tasks","arguments":"{}"}}]
    tool_calls          TEXT,

    -- 工具调用 ID（仅 role=tool 时有值，对应 assistant 调用的 id）
    tool_call_id        TEXT,

    -- 技能触发词（仅 user 消息；如 "/weekly"）
    skill_trigger       TEXT,

    -- 创建时间（ISO-8601）
    created_at          TEXT NOT NULL,

    FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
);

-- ============================================================
-- 3. 索引
-- ============================================================

-- 按会话加载历史（核心查询）
CREATE INDEX idx_ai_messages_conv_created
  ON ai_messages(conversation_id, created_at);

-- 按 updated_at 倒序（侧边栏"最近活跃"排序）
CREATE INDEX idx_ai_conversations_updated
  ON ai_conversations(archived, updated_at DESC);

-- 按 archived 过滤 + 创建时间倒序
CREATE INDEX idx_ai_conversations_archived_created
  ON ai_conversations(archived, created_at DESC);
