-- ============================================================================
-- 0021_project_docs.sql：项目文档（v2.29.0）
--
-- - project_docs：层级页面（parent_id 自引用，sort_order 同级排序）
--   - content 存 Markdown 原文
--   - version 用于乐观锁冲突检测（每次保存 +1）
-- - project_doc_versions：版本快照（手动保存 / 自动检查点 / 恢复前快照）
-- - project_doc_task_links：页面与任务的多对多关联（双向查询）
--
-- 外键级联：删除项目 → 文档 → 文档版本 / 任务关联
-- ============================================================================

CREATE TABLE IF NOT EXISTS project_docs (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL,
    parent_id   TEXT,
    title       TEXT NOT NULL DEFAULT '',
    content     TEXT NOT NULL DEFAULT '',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    version     INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES project_docs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_docs_project ON project_docs(project_id);
CREATE INDEX IF NOT EXISTS idx_project_docs_parent ON project_docs(parent_id);
CREATE INDEX IF NOT EXISTS idx_project_docs_sort ON project_docs(project_id, parent_id, sort_order);

CREATE TABLE IF NOT EXISTS project_doc_versions (
    id          TEXT PRIMARY KEY,
    doc_id      TEXT NOT NULL,
    version     INTEGER NOT NULL,
    title       TEXT NOT NULL DEFAULT '',
    content     TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    FOREIGN KEY (doc_id) REFERENCES project_docs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_doc_versions_doc
    ON project_doc_versions(doc_id, created_at);

CREATE TABLE IF NOT EXISTS project_doc_task_links (
    doc_id      TEXT NOT NULL,
    task_id     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (doc_id, task_id),
    FOREIGN KEY (doc_id) REFERENCES project_docs(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_doc_task_links_task
    ON project_doc_task_links(task_id);
