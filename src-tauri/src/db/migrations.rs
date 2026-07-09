//! 数据库迁移执行器

use rusqlite::Connection;
use crate::db::DbPool;

const MIGRATIONS: &[(&str, &str)] = &[
    ("0001_init", include_str!("../../migrations/0001_init.sql")),
    ("0002_energy", include_str!("../../migrations/0002_energy.sql")),
    ("0003_focus_pause", include_str!("../../migrations/0003_focus_pause.sql")),
    ("0004_project_notes_reviews", include_str!("../../migrations/0004_project_notes_reviews.sql")),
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
