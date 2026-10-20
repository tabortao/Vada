-- ============================================================================
-- 0004_project_notes_reviews.sql：项目备注 + 项目复盘（v1.9.0）
--
-- - project_notes：项目备注（朋友圈样式，按年月分组，支持多图）
-- - project_reviews：项目复盘（多个，按时间倒序）
-- - 复用 attachments 表存储图片（category = 'note' / 'review'）
-- ============================================================================

CREATE TABLE IF NOT EXISTS project_notes (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL,
    content     TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_notes_project ON project_notes(project_id);
CREATE INDEX IF NOT EXISTS idx_project_notes_created ON project_notes(created_at);

CREATE TABLE IF NOT EXISTS project_reviews (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL,
    title       TEXT NOT NULL DEFAULT '',
    content     TEXT NOT NULL DEFAULT '',
    mood        TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_reviews_project ON project_reviews(project_id);
CREATE INDEX IF NOT EXISTS idx_project_reviews_created ON project_reviews(created_at);
