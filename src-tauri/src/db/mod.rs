//! 数据库模块
//!
//! 使用 rusqlite + r2d2 连接池

pub mod migrations;
pub mod models;

use std::path::Path;
use std::sync::Arc;

use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::OpenFlags;

/// 连接池别名
pub type DbPool = Pool<SqliteConnectionManager>;

/// 初始化连接池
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
