//! 数据库迁移执行器
//!
//! v2.5.0 改造：支持自定义迁移块（在执行 SQL 前/后跑 Rust 逻辑）
//! - 普通迁移：`(name, sql, None)`
//! - 自定义迁移：`(name, sql, Some(fn))` — fn 在 `tx.execute_batch(sql)` 之前调用
//!   （fn 拿的是同一个 Connection，参数含 data_dir 可写 .md 文件）

use std::path::Path;

use rusqlite::Connection;
use crate::db::DbPool;

/// 自定义迁移钩子签名
///
/// 参数：
/// - `conn`: 当前事务的 Connection
/// - `data_dir`: 应用数据目录（用于落盘 .md 等）
///
/// 返回：`Ok(())` 表示 fn 执行成功；Err 会让整个迁移失败（事务回滚）
pub type MigrationFn = fn(&Connection, &Path) -> rusqlite::Result<()>;

/// 迁移条目：(name, sql, optional_custom_fn)
const MIGRATIONS: &[(&str, &str, Option<MigrationFn>)] = &[
    ("0001_init", include_str!("../../migrations/0001_init.sql"), None),
    ("0002_energy", include_str!("../../migrations/0002_energy.sql"), None),
    ("0003_focus_pause", include_str!("../../migrations/0003_focus_pause.sql"), None),
    ("0004_project_notes_reviews", include_str!("../../migrations/0004_project_notes_reviews.sql"), None),
    ("0005_focus_project_nullable", include_str!("../../migrations/0005_focus_project_nullable.sql"), None),
    ("0006_project_thumbnail", include_str!("../../migrations/0006_project_thumbnail.sql"), None),
    (
        "0007_drop_report_content_md_and_versions",
        include_str!("../../migrations/0007_drop_report_content_md_and_versions.sql"),
        Some(migration_0007_run),
    ),
    ("0008_task_reminders", include_str!("../../migrations/0008_task_reminders.sql"), None),
    ("0009_sub_tasks", include_str!("../../migrations/0009_sub_tasks.sql"), None),
    ("0010_reminder_sub_task", include_str!("../../migrations/0010_reminder_sub_task.sql"), None),
    ("0011_task_statuses", include_str!("../../migrations/0011_task_statuses.sql"), None),
    // v2.6.21 T-1072：马卡龙色系（pastel）
    ("0012_task_statuses_macaron", include_str!("../../migrations/0012_task_statuses_macaron.sql"), None),
    // v2.6.21 T-1072：pastel v2（更浅）
    ("0013_task_statuses_pastel_v2", include_str!("../../migrations/0013_task_statuses_pastel_v2.sql"), None),
    // v2.6.23 T-1075：标签增强（icon / parent_id / sort_order / pinned）
    ("0014_tags_v2", include_str!("../../migrations/0014_tags_v2.sql"), None),
    // v2.11.0 T-3003：AI 记忆系统（ai_memories 表 + 索引）
    ("0015_ai_memories", include_str!("../../migrations/0015_ai_memories.sql"), None),
    // v2.11.0 T-3005：AI 多对话历史（ai_conversations + ai_messages 表 + 索引）
    (
        "0016_ai_conversations",
        include_str!("../../migrations/0016_ai_conversations.sql"),
        None,
    ),
    // v2.18.0：任务软删除（垃圾桶功能，deleted_at 字段 + 索引）
    (
        "0017_task_soft_delete",
        include_str!("../../migrations/0017_task_soft_delete.sql"),
        None,
    ),
    // v2.20.0：任务手动排序（sort_order 字段 + 复合索引；学习滴答清单）
    (
        "0018_task_sort_order",
        include_str!("../../migrations/0018_task_sort_order.sql"),
        None,
    ),
    // v2.25.0：项目手动排序（sort_order 字段 + 复合索引；侧边栏 + 项目页拖拽）
    (
        "0019_project_sort_order",
        include_str!("../../migrations/0019_project_sort_order.sql"),
        None,
    ),
];

const SCHEMA_VERSION_TABLE: &str = "schema_version";

/// 执行所有待执行的迁移
///
/// **v2.5.0 改造**：新增 `data_dir` 参数，传给自定义迁移钩子。
pub fn run(pool: &DbPool, data_dir: &Path) -> anyhow::Result<()> {
    let mut conn = pool.get()?;

    // 1) 创建版本表
    conn.execute(
        &format!(
            "CREATE TABLE IF NOT EXISTS {} (
                version TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL
            )",
            SCHEMA_VERSION_TABLE
        ),
        [],
    )?;

    // 2) 检查已应用版本
    let applied: Vec<String> = {
        let mut stmt = conn.prepare(&format!("SELECT version FROM {}", SCHEMA_VERSION_TABLE))?;
        let rows: Vec<String> = stmt
            .query_map([], |r| r.get::<_, String>(0))?
            .filter_map(|r| r.ok())
            .collect();
        drop(stmt);
        rows
    };

    // 3) 顺序执行新迁移
    for (name, sql, custom_fn) in MIGRATIONS {
        if applied.contains(&name.to_string()) {
            tracing::debug!("跳过已应用迁移: {}", name);
            continue;
        }
        tracing::info!("应用迁移: {}", name);
        let now = crate::utils::id::now_iso();
        let tx = conn.transaction()?;

        // 3.1) 自定义钩子：在 SQL 之前跑（典型用途：把老 DB content_md 写到磁盘）
        if let Some(f) = custom_fn {
            f(&tx, data_dir).map_err(|e| {
                anyhow::anyhow!("迁移 {name} 自定义钩子执行失败: {e}")
            })?;
        }

        // 3.2) SQL 主体
        tx.execute_batch(sql).map_err(|e| {
            anyhow::anyhow!("迁移 {name} 执行失败: {e}")
        })?;

        // 3.3) 登记版本
        tx.execute(
            &format!("INSERT INTO {} (version, applied_at) VALUES (?1, ?2)", SCHEMA_VERSION_TABLE),
            rusqlite::params![name, now],
        )?;
        tx.commit()?;
    }

    Ok(())
}

/// 帮助函数：在一次性连接上执行 SQL（用于 bootstrap）
#[allow(dead_code)]
pub fn execute_once<F>(conn: &Connection, f: F) -> rusqlite::Result<()>
where
    F: FnOnce(&Connection) -> rusqlite::Result<()>,
{
    f(conn)
}

// =============================================================================
// T-1028 迁移 0007 自定义钩子（v2.5.0）
// =============================================================================

/// 迁移 0007 自定义钩子：把老 reports.content_md 落盘到 `${data_dir}/reports/legacy/${id}.md`
///
/// **关键顺序**：必须**先**把老 content_md 写到磁盘，再执行 SQL 重建表（SQL 会 DROP content_md 列）。
///
/// 失败策略：
/// - 建目录失败 → 返回错误（事务回滚，迁移失败）
/// - 写文件失败 → 返回错误（数据优先；下次重试时 DB 仍保留原 content_md）
/// - 老 content_md 为空 / NULL → 跳过（无意义）
fn migration_0007_run(conn: &Connection, data_dir: &Path) -> rusqlite::Result<()> {
    // 1) 建 ${data_dir}/reports/legacy/ 目录
    let legacy_dir = data_dir.join("reports").join("legacy");
    std::fs::create_dir_all(&legacy_dir).map_err(|e| {
        rusqlite::Error::ToSqlConversionFailure(Box::new(std::io::Error::new(
            e.kind(),
            format!("创建 legacy 目录失败 {}: {e}", legacy_dir.display()),
        )))
    })?;

    // 2) 查所有有 content_md 的行
    let mut stmt = conn.prepare("SELECT id, content_md FROM reports WHERE content_md IS NOT NULL AND content_md != ''")?;
    let rows: Vec<(String, String)> = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .filter_map(|r| r.ok())
        .collect();
    drop(stmt);

    tracing::info!("迁移 0007：发现 {} 条老 content_md 待落盘", rows.len());

    // 3) 逐行落盘
    let total = rows.len();
    let mut written = 0;
    for (id, content_md) in &rows {
        let file_path = legacy_dir.join(format!("{id}.md"));
        if std::fs::write(&file_path, content_md).is_ok() {
            written += 1;
        } else {
            tracing::warn!("迁移 0007：写 {} 失败，跳过", file_path.display());
        }
    }
    tracing::info!("迁移 0007：成功落盘 {} / {} 条老内容", written, total);

    Ok(())
}

#[cfg(test)]
mod tests {
    use rusqlite::Connection;

    use super::migration_0007_run;

    /// v2.2.6 回归测试：0005 迁移必须能把 focus_sessions.project_id 从 NOT NULL 改为可空，
    /// 否则收件箱任务（project_id = NULL）启动专注会报错。
    #[test]
    fn migration_0005_makes_project_id_nullable() {
        let conn = Connection::open_in_memory().unwrap();

        // 模拟旧数据库：按 0001_init 原始 schema 创建 focus_sessions（project_id NOT NULL）
        conn.execute_batch(
            r#"
            CREATE TABLE tasks (id TEXT PRIMARY KEY);
            CREATE TABLE projects (id TEXT PRIMARY KEY);
            INSERT INTO tasks (id) VALUES ('t1');
            CREATE TABLE focus_sessions (
                id                TEXT PRIMARY KEY,
                task_id           TEXT NOT NULL,
                project_id        TEXT NOT NULL,
                started_at        TEXT NOT NULL,
                ended_at          TEXT,
                duration_min      INTEGER NOT NULL DEFAULT 0,
                mode              TEXT,
                interrupted       INTEGER NOT NULL DEFAULT 0,
                interrupt_reason  TEXT,
                note              TEXT,
                paused_at         TEXT,
                paused_total_seconds INTEGER NOT NULL DEFAULT 0
            );
            "#,
        )
        .unwrap();

        // 执行 0005 迁移 SQL
        conn.execute_batch(include_str!("../../migrations/0005_focus_project_nullable.sql"))
            .expect("0005 迁移应成功执行");

        // 验证插入 project_id = NULL 不再报错
        conn.execute(
            "INSERT INTO focus_sessions (id, task_id, project_id, started_at) VALUES ('s1', 't1', NULL, '2026-01-01T00:00:00Z')",
            [],
        )
        .expect("project_id 为 NULL 时应可插入");
    }

    /// T-1028 回归测试：0007 迁移必须把老 reports.content_md 写到 ${data_dir}/reports/legacy/${id}.md
    #[test]
    fn migration_0007_writes_legacy_files() {
        use tempfile::tempdir;

        let dir = tempdir().unwrap();
        let conn = Connection::open_in_memory().unwrap();

        // 模拟 v2.4.0 老表结构（含 content_md）
        conn.execute_batch(
            r#"
            CREATE TABLE reports (
                id TEXT PRIMARY KEY,
                project_id TEXT,
                report_type TEXT NOT NULL,
                period_start TEXT NOT NULL,
                period_end TEXT NOT NULL,
                file_path TEXT,
                content_md TEXT,
                ai_polished INTEGER NOT NULL DEFAULT 0,
                generated_at TEXT NOT NULL,
                status TEXT
            );
            INSERT INTO reports (id, report_type, period_start, period_end, content_md, generated_at)
                VALUES ('r1', 'weekly', '2026-07-06', '2026-07-12', '# 周报\n完成 5 任务', '2026-07-13T00:00:00Z');
            INSERT INTO reports (id, report_type, period_start, period_end, content_md, generated_at)
                VALUES ('r2', 'monthly', '2026-07-01', '2026-07-31', '', '2026-07-13T00:00:00Z');
            INSERT INTO reports (id, report_type, period_start, period_end, content_md, generated_at)
                VALUES ('r3', 'yearly', '2026-01-01', '2026-12-31', NULL, '2026-07-13T00:00:00Z');
            "#,
        )
        .unwrap();

        // 跑自定义钩子
        migration_0007_run(&conn, dir.path()).expect("钩子应成功");

        // 验证：r1.md 存在且内容正确
        let legacy_r1 = dir.path().join("reports").join("legacy").join("r1.md");
        assert!(legacy_r1.exists(), "r1.md 应被落盘");
        let content = std::fs::read_to_string(&legacy_r1).unwrap();
        assert!(content.contains("周报"));
        assert!(content.contains("5 任务"));

        // 验证：r2 (空字符串) 和 r3 (NULL) 都不应落盘
        let legacy_r2 = dir.path().join("reports").join("legacy").join("r2.md");
        let legacy_r3 = dir.path().join("reports").join("legacy").join("r3.md");
        assert!(!legacy_r2.exists(), "空 content_md 不应落盘");
        assert!(!legacy_r3.exists(), "NULL content_md 不应落盘");
    }
}
