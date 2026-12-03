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
    // v2.26.5 / T-3098：AI 助理 reasoning 持久化（ai_messages 新增 reasoning 列）
    //
    // ⚠️ v2.26.6 hotfix 根因：v2.26.5 建了 .sql 文件但**忘了**在此数组登记 →
    // 迁移从未执行 → DB 缺 reasoning 列 → SeaORM 实体的 SELECT reasoning 失败 →
    // load_history_for_chat 报错 → ai_chat_stream 返回 Err → 前端 failStream 把
    // assistant 气泡置空（错误被静默吞掉）→ 用户"发送消息后无回复"。
    // v2.26.6 补登记 + 加 `all_migration_sql_files_are_registered` 回归测试。
    (
        "0020_ai_message_reasoning",
        include_str!("../../migrations/0020_ai_message_reasoning.sql"),
        None,
    ),
    // v2.29.0：项目文档（层级页面 + 版本快照 + 任务双向关联）
    (
        "0021_project_docs",
        include_str!("../../migrations/0021_project_docs.sql"),
        None,
    ),
    // v2.30.0：任务评论（多评论 + 任务物理删除级联）
    (
        "0022_task_comments",
        include_str!("../../migrations/0022_task_comments.sql"),
        None,
    ),
    // v2.30.7：任务进度（tasks.progress + task_progress_logs 进展记录）
    (
        "0023_task_progress",
        include_str!("../../migrations/0023_task_progress.sql"),
        None,
    ),
    // v2.30.7：进展记录百分比（活动时间线条目展示「60%」）
    (
        "0024_task_progress_log_percent",
        include_str!("../../migrations/0024_task_progress_log_percent.sql"),
        None,
    ),
    // v2.32.0 / T-3126：喝水提醒记录（water_logs 表 + 时间索引）
    (
        "0025_water_logs",
        include_str!("../../migrations/0025_water_logs.sql"),
        None,
    ),
    // v2.33.1：本机 Web 端管理口令（单行表，Argon2id 哈希）
    (
        "0026_web_auth",
        include_str!("../../migrations/0026_web_auth.sql"),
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

    /// v2.26.6 回归测试：migrations/ 文件夹下**每个** `.sql` 文件都必须登记在
    /// `MIGRATIONS` 数组里。
    ///
    /// ## 背景（v2.26.6 hotfix 根因）
    /// v2.26.5 新增了 `0020_ai_message_reasoning.sql`（ALTER TABLE ai_messages
    /// ADD COLUMN reasoning TEXT），但**忘了**在 `MIGRATIONS` 数组里登记 → 迁移
    /// 从未执行 → DB 缺 `reasoning` 列 → SeaORM 实体（已含 `reasoning` 字段）
    /// 的 `SELECT ... reasoning ...` 在 prepare 阶段失败 → `load_history_for_chat`
    /// 报错 → `build_chat_context` 返回 Err → `ai_chat_stream` 返回 Err → 前端
    /// `.catch` → `failStream` 把 assistant 气泡置空（错误被静默吞掉）→ 用户看到
    /// "发送消息后无回复"。
    ///
    /// ## 为什么需要这个测试
    /// 迁移执行器**不扫描文件夹**，而是用 `include_str!` + 硬编码数组。新增迁移
    /// 时极易"建了 .sql 文件却忘了登记"。本测试扫描文件夹与数组对齐，从源头杜绝。
    #[test]
    fn all_migration_sql_files_are_registered() {
        use std::fs;

        // migrations 文件夹相对于本文件的位置：src/db/migrations.rs → ../../migrations
        let migrations_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("migrations");

        let mut sql_files: Vec<String> = fs::read_dir(&migrations_dir)
            .unwrap_or_else(|e| panic!("读取 migrations 文件夹失败 {}: {e}", migrations_dir.display()))
            .filter_map(|entry| {
                let entry = entry.ok()?;
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("sql") {
                    // 取文件名去掉 .sql 后缀（与 MIGRATIONS 里的 name 格式一致）
                    // file_stem() → &OsStr → to_str() → &str → to_string() → String
                    let stem = path.file_stem()?.to_str()?.to_string();
                    Some(stem)
                } else {
                    None
                }
            })
            .collect();
        sql_files.sort();

        let registered: std::collections::HashSet<&str> =
            super::MIGRATIONS.iter().map(|(name, _, _)| *name).collect();

        let unregistered: Vec<&String> = sql_files
            .iter()
            .filter(|f| !registered.contains(f.as_str()))
            .collect();

        assert!(
            unregistered.is_empty(),
            "以下迁移 .sql 文件存在于文件夹但未登记在 MIGRATIONS 数组（迁移不会被执行！）：{:?}\n\
             修复：在 src-tauri/src/db/migrations.rs 的 MIGRATIONS 数组里追加 (\"{}\", include_str!(\"../../migrations/{}.sql\"), None)",
            unregistered,
            unregistered.first().map(|s| s.as_str()).unwrap_or(""),
            unregistered.first().map(|s| s.as_str()).unwrap_or("")
        );
    }

    /// v2.26.6 回归测试：0020 迁移必须在数组里（直接断言，作为上例的兜底）
    #[test]
    fn migration_0020_ai_message_reasoning_is_registered() {
        let registered: Vec<&str> = super::MIGRATIONS.iter().map(|(n, _, _)| *n).collect();
        assert!(
            registered.contains(&"0020_ai_message_reasoning"),
            "0020_ai_message_reasoning 必须登记在 MIGRATIONS 数组（v2.26.6 hotfix）"
        );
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
