//! 数据库模块
//!
//! 双轨连接池：
//! - `DbPool` (rusqlite + r2d2)：旧 service 仍在用
//! - `DatabaseConnection` (SeaORM)：M2 起新 service 切换
//!
//! 两套连接指向同一 SQLite 文件（`PRAGMA` 共享）。

pub mod entities;
pub mod migrations;
pub mod models;

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::OpenFlags;
use sea_orm::sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqliteSynchronous};
use sea_orm::{ConnectOptions, Database, DatabaseConnection};

/// 连接池别名
pub type DbPool = Pool<SqliteConnectionManager>;

/// 初始化 rusqlite 连接池（旧服务使用）
pub fn init_pool(path: &Path) -> anyhow::Result<Arc<DbPool>> {
    let manager = SqliteConnectionManager::file(path)
        .with_flags(
            OpenFlags::SQLITE_OPEN_READ_WRITE
                | OpenFlags::SQLITE_OPEN_CREATE
                | OpenFlags::SQLITE_OPEN_URI,
        )
        // SQLite PRAGMA 是连接级配置，必须对每条连接执行，
        // 否则 r2d2 后续连接会退回 foreign_keys=OFF、busy_timeout=0。
        .with_init(|conn| {
            conn.execute_batch(
                "PRAGMA foreign_keys = ON;
                 PRAGMA journal_mode = WAL;
                 PRAGMA synchronous = NORMAL;
                 PRAGMA busy_timeout = 5000;",
            )
        });

    let pool = Pool::builder()
        .max_size(8)
        .build(manager)
        .map_err(|e| anyhow::anyhow!("创建连接池失败: {e}"))?;

    Ok(Arc::new(pool))
}

/// 初始化 SeaORM 连接（异步）
///
/// `path` 是 SQLite 文件路径，转为 `sqlite://` URL。
///
/// 通过 `map_sqlx_sqlite_opts` 让连接池中的每条连接都启用
/// busy_timeout / WAL / synchronous / foreign_keys，避免并发写直接 SQLITE_BUSY。
pub async fn init_sea(path: &Path) -> anyhow::Result<DatabaseConnection> {
    let url = format!("sqlite://{}?mode=rwc", path.display());
    let mut options = ConnectOptions::new(url);
    options
        .max_connections(8)
        .map_sqlx_sqlite_opts(|opts: SqliteConnectOptions| {
            opts.busy_timeout(Duration::from_secs(5))
                .journal_mode(SqliteJournalMode::Wal)
                .synchronous(SqliteSynchronous::Normal)
                .foreign_keys(true)
        });

    let db = Database::connect(options).await?;
    Ok(db)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Statement};

    #[tokio::test]
    async fn sea_connections_enable_foreign_keys_and_busy_timeout() {
        let dir = tempfile::tempdir().expect("tempdir");
        let path = dir.path().join("pragma_test.db");
        let db = init_sea(&path).await.expect("init_sea");

        let fk = db
            .query_one(Statement::from_string(
                DbBackend::Sqlite,
                "PRAGMA foreign_keys;".to_string(),
            ))
            .await
            .expect("query foreign_keys")
            .expect("row");
        assert_eq!(fk.try_get_by::<i64, _>(0).unwrap_or(-1), 1);

        let busy = db
            .query_one(Statement::from_string(
                DbBackend::Sqlite,
                "PRAGMA busy_timeout;".to_string(),
            ))
            .await
            .expect("query busy_timeout")
            .expect("row");
        assert_eq!(busy.try_get_by::<i64, _>(0).unwrap_or(-1), 5000);
    }
}
