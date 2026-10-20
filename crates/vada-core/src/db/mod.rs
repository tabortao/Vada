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

use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::OpenFlags;
use sea_orm::{Database, DatabaseConnection};

/// 连接池别名
pub type DbPool = Pool<SqliteConnectionManager>;

/// 初始化 rusqlite 连接池（旧服务使用）
pub fn init_pool(path: &Path) -> anyhow::Result<Arc<DbPool>> {
    let manager = SqliteConnectionManager::file(path).with_flags(
        OpenFlags::SQLITE_OPEN_READ_WRITE
            | OpenFlags::SQLITE_OPEN_CREATE
            | OpenFlags::SQLITE_OPEN_URI,
    );

    let pool = Pool::builder()
        .max_size(8)
        .build(manager)
        .map_err(|e| anyhow::anyhow!("创建连接池失败: {e}"))?;

    // 在初始连接上启用外键 + WAL
    {
        let conn = pool.get()?;
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;",
        )?;
    }

    Ok(Arc::new(pool))
}

/// 初始化 SeaORM 连接（异步）
///
/// `path` 是 SQLite 文件路径，转为 `sqlite://` URL。
pub async fn init_sea(path: &Path) -> anyhow::Result<DatabaseConnection> {
    let url = format!("sqlite://{}?mode=rwc", path.display());
    let db = Database::connect(&url).await?;
    Ok(db)
}
