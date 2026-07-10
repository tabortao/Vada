//! 数据库迁移执行器

use rusqlite::Connection;
use crate::db::DbPool;

const MIGRATIONS: &[(&str, &str)] = &[
    ("0001_init", include_str!("../../migrations/0001_init.sql")),
    ("0002_energy", include_str!("../../migrations/0002_energy.sql")),
    ("0003_focus_pause", include_str!("../../migrations/0003_focus_pause.sql")),
    ("0004_project_notes_reviews", include_str!("../../migrations/0004_project_notes_reviews.sql")),
    ("0005_focus_project_nullable", include_str!("../../migrations/0005_focus_project_nullable.sql")),
    ("0006_project_thumbnail", include_str!("../../migrations/0006_project_thumbnail.sql")),
];

const SCHEMA_VERSION_TABLE: &str = "schema_version";

/// 执行所有待执行的迁移
pub fn run(pool: &DbPool) -> anyhow::Result<()> {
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
    for (name, sql) in MIGRATIONS {
        if applied.contains(&name.to_string()) {
            tracing::debug!("跳过已应用迁移: {}", name);
            continue;
        }
        tracing::info!("应用迁移: {}", name);
        let now = crate::utils::id::now_iso();
        let tx = conn.transaction()?;
        tx.execute_batch(sql).map_err(|e| {
            anyhow::anyhow!("迁移 {name} 执行失败: {e}")
        })?;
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

#[cfg(test)]
mod tests {
    use rusqlite::Connection;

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
}
