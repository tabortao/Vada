-- Vada 初始化迁移
-- 共 9 张核心表 + settings 单例表

-- ============================================================================
-- settings：单例配置（JSON 全文）
-- ============================================================================
CREATE TABLE IF NOT EXISTS settings (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    payload   TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- ============================================================================
-- projects：项目主表
-- ============================================================================
CREATE TABLE IF NOT EXISTS projects (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    code         TEXT,
    type         TEXT NOT NULL DEFAULT 'other',  -- green / sponge / energy / other
    phase        TEXT NOT NULL DEFAULT 'pre_consult', -- 阶段
    client       TEXT,
    start_date   TEXT,
    end_date     TEXT,
    status       TEXT NOT NULL DEFAULT 'active', -- active / archived
    archived_at  TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    notes        TEXT,
    folder_path  TEXT NOT NULL,
    color        TEXT
);

CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_type   ON projects(type);

-- ============================================================================
-- tags：标签
-- ============================================================================
CREATE TABLE IF NOT EXISTS tags (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    color      TEXT NOT NULL,
    scope      TEXT NOT NULL DEFAULT 'task', -- task / project
    created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_name_scope ON tags(name, scope);

-- ============================================================================
-- tasks：任务（强绑 project_id，未绑则 inbox=true）
-- ============================================================================
CREATE TABLE IF NOT EXISTS tasks (
    id                TEXT PRIMARY KEY,
    project_id        TEXT,
    title             TEXT NOT NULL,
    description       TEXT,
    priority          INTEGER NOT NULL DEFAULT 2,  -- 0/1/2/3
    status            TEXT NOT NULL DEFAULT 'todo', -- todo/doing/done/cancelled
    due_date          TEXT,
    started_at        TEXT,
    completed_at      TEXT,
    estimated_minutes INTEGER,
    actual_minutes    INTEGER NOT NULL DEFAULT 0,
    is_favorite       INTEGER NOT NULL DEFAULT 0,
    inbox             INTEGER NOT NULL DEFAULT 0,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_project   ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status    ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due       ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_priority  ON tasks(priority);
CREATE INDEX IF NOT EXISTS idx_tasks_inbox     ON tasks(inbox);

-- ============================================================================
-- task_tags：任务-标签多对多
-- ============================================================================
CREATE TABLE IF NOT EXISTS task_tags (
    task_id TEXT NOT NULL,
    tag_id  TEXT NOT NULL,
    PRIMARY KEY (task_id, tag_id),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id)  REFERENCES tags(id)  ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_tags_tag ON task_tags(tag_id);

-- ============================================================================
-- payment_nodes：收款节点
-- ============================================================================
CREATE TABLE IF NOT EXISTS payment_nodes (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL,
    node_name     TEXT NOT NULL,
    amount        REAL NOT NULL DEFAULT 0,
    expected_date TEXT,
    actual_date   TEXT,
    actual_amount REAL,
    status        TEXT NOT NULL DEFAULT 'pending', -- pending/received/overdue
    notes         TEXT,
    created_at    TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_payment_project ON payment_nodes(project_id);

-- ============================================================================
-- attachments：附件元数据
-- ============================================================================
CREATE TABLE IF NOT EXISTS attachments (
    id            TEXT PRIMARY KEY,
    task_id       TEXT,
    project_id    TEXT NOT NULL,
    file_name     TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    absolute_path TEXT NOT NULL,
    file_size     INTEGER NOT NULL DEFAULT 0,
    mime_type     TEXT,
    category      TEXT,
    added_at      TEXT NOT NULL,
    added_by      TEXT,
    FOREIGN KEY (task_id)    REFERENCES tasks(id)    ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attachments_task    ON attachments(task_id);
CREATE INDEX IF NOT EXISTS idx_attachments_project ON attachments(project_id);

-- ============================================================================
-- focus_sessions：专注记录
-- ============================================================================
CREATE TABLE IF NOT EXISTS focus_sessions (
    id                TEXT PRIMARY KEY,
    task_id           TEXT NOT NULL,
    project_id        TEXT,  -- v2.2.6：可空，支持收件箱任务专注
    started_at        TEXT NOT NULL,
    ended_at          TEXT,
    duration_min      INTEGER NOT NULL DEFAULT 0,
    mode              TEXT,
    interrupted       INTEGER NOT NULL DEFAULT 0,
    interrupt_reason  TEXT,
    note              TEXT,
    FOREIGN KEY (task_id)    REFERENCES tasks(id)    ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_focus_task    ON focus_sessions(task_id);
CREATE INDEX IF NOT EXISTS idx_focus_project ON focus_sessions(project_id);

-- ============================================================================
-- reports：报告元数据
-- ============================================================================
CREATE TABLE IF NOT EXISTS reports (
    id            TEXT PRIMARY KEY,
    project_id    TEXT,
    report_type   TEXT NOT NULL, -- weekly/monthly/yearly/risk
    period_start  TEXT NOT NULL,
    period_end    TEXT NOT NULL,
    file_path     TEXT,
    content_md    TEXT,
    ai_polished   INTEGER NOT NULL DEFAULT 0,
    generated_at  TEXT NOT NULL,
    status        TEXT,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_type    ON reports(report_type);
CREATE INDEX IF NOT EXISTS idx_reports_project ON reports(project_id);

-- ============================================================================
-- reviews：复盘记录
-- ============================================================================
CREATE TABLE IF NOT EXISTS reviews (
    id              TEXT PRIMARY KEY,
    review_type     TEXT NOT NULL, -- daily/weekly/monthly/yearly
    period_key      TEXT NOT NULL,
    completed_tasks INTEGER,
    total_minutes   INTEGER,
    energy_avg      REAL,
    mood            TEXT,
    notes           TEXT,
    ai_summary      TEXT,
    created_at      TEXT NOT NULL,
    UNIQUE(review_type, period_key)
);

CREATE INDEX IF NOT EXISTS idx_reviews_type ON reviews(review_type);
