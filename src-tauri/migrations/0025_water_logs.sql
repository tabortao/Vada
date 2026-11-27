-- ============================================================================
-- 0025_water_logs.sql：喝水提醒记录（v2.32.0 / T-3126）
--
-- - 每次点击「喝了 xxx ml」写入一条记录
-- - logged_at 存 UTC ISO-8601；统计时在 Rust 侧按本地日期分组
-- - 独立建表（而不是塞进 settings JSON），便于后续历史 / 周统计扩展
-- ============================================================================

CREATE TABLE IF NOT EXISTS water_logs (
    id          TEXT PRIMARY KEY,
    amount_ml   INTEGER NOT NULL,
    logged_at   TEXT NOT NULL,
    created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_water_logs_logged_at
    ON water_logs(logged_at);
