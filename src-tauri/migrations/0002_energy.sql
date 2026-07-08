-- ============================================================================
-- 0002_energy.sql：能量记录（M2-C）
-- 用于记录每日能量自评 1-10，支持时间序列可视化与任务完成率关联
-- ============================================================================

CREATE TABLE IF NOT EXISTS energy_records (
    id           TEXT PRIMARY KEY,
    energy       INTEGER NOT NULL CHECK (energy BETWEEN 1 AND 10),
    mood         TEXT,                         -- 心情标签（可选：happy / tired / stressed / focused / ...）
    note         TEXT,                         -- 自由备注
    recorded_at  TEXT NOT NULL,                -- 用户记录时间（ISO-8601）
    created_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_energy_records_recorded_at
    ON energy_records(recorded_at);
