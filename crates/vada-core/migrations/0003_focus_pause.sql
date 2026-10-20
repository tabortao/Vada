-- ============================================================================
-- 0003_focus_pause.sql：focus_sessions 暂停/恢复支持（v1.5.0）
-- 用于悬浮球单击暂停 / 双击结束（T-1009）
-- ============================================================================

-- paused_at：当前段暂停时间戳（NULL = 未暂停）
-- paused_total_seconds：累计已经历的暂停时长（秒），用于从 started_at 准确扣减
ALTER TABLE focus_sessions
    ADD COLUMN paused_at TEXT;

ALTER TABLE focus_sessions
    ADD COLUMN paused_total_seconds INTEGER NOT NULL DEFAULT 0;
