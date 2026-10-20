-- 报告模块 v2.5.0 数据格式变更（T-1028）
--
-- 主要变更：
-- 1. 移除 reports.content_md（改用磁盘 .md 文件）
-- 2. 新增 reports.file_size（缓存字节数）/ title（可读标题）/ updated_at（最近一次内容修改时间）
-- 3. reports.file_path 改为 NOT NULL（v2.5.0 强制）
-- 4. 新增 report_versions 表（版本历史快照）
--
-- 重要：老 content_md 落盘逻辑由 Rust 迁移块（migrations::migration_0007_run）处理，
--       在执行本 SQL 前先把 content_md 写到 ${data_dir}/reports/legacy/${id}.md。
--       本 SQL 仅做 schema 变更。

-- =============================================================================
-- Step 1: 重建 reports 表（移除 content_md，新增 file_size/title/updated_at）
-- =============================================================================
-- SQLite 不支持 DROP COLUMN，标准做法：CREATE NEW → COPY → DROP → RENAME
CREATE TABLE reports_new (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT,                            -- NULL = 全局报告
    report_type TEXT NOT NULL,                  -- weekly/monthly/yearly/adhoc/risk
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    file_path TEXT NOT NULL DEFAULT '',         -- v2.5.0 强制；老数据若空则 migration step 后由 Rust 兜底
    file_size INTEGER,                          -- 缓存字节数，列表渲染用
    title TEXT,                                 -- 可读标题（默认 = report_period + project name）
    ai_polished INTEGER NOT NULL DEFAULT 0,
    generated_at TEXT NOT NULL,
    updated_at TEXT,                            -- 最近一次内容修改时间
    status TEXT                                 -- draft/final/archived
);

INSERT INTO reports_new (id, project_id, report_type, period_start, period_end,
                         file_path, file_size, title, ai_polished, generated_at, updated_at, status)
  SELECT id, project_id, report_type, period_start, period_end,
         COALESCE(file_path, ''),
         LENGTH(COALESCE(content_md, '')),
         NULL,
         ai_polished, generated_at, NULL, status
  FROM reports;

DROP TABLE reports;
ALTER TABLE reports_new RENAME TO reports;

CREATE INDEX IF NOT EXISTS idx_reports_project ON reports(project_id);
CREATE INDEX IF NOT EXISTS idx_reports_type ON reports(report_type);
CREATE INDEX IF NOT EXISTS idx_reports_generated_at ON reports(generated_at);

-- =============================================================================
-- Step 2: 新增 report_versions 表（每次编辑/AI 润色/恢复 留快照）
-- =============================================================================
CREATE TABLE report_versions (
    id TEXT PRIMARY KEY NOT NULL,
    report_id TEXT NOT NULL,
    content_md TEXT NOT NULL,                   -- 快照内容（仍存 DB，不存磁盘）
    reason TEXT NOT NULL,                       -- initial / edit / ai_polish / restore
    created_at TEXT NOT NULL,
    created_by TEXT,                            -- 'user' / 'ai' / 'system'
    FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_report_versions_report ON report_versions(report_id, created_at DESC);
