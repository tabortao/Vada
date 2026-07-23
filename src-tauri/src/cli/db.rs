//! v2.10.0：CLI 数据库连接管理
//!
//! ## DB 路径解析优先级
//! 1. `--db-path` 命令行参数（最高）
//! 2. `VADA_DB_PATH` 环境变量
//! 3. `{dirs::data_dir()}/Vada/vada.db`（默认，T-3017 / v2.11.10 调整）
//!
//! ## 跨平台默认路径（T-3017 / v2.11.10 调整后）
//! | 平台 | 路径 |
//! | --- | --- |
//! | Windows | `C:\Users\<You>\AppData\Roaming\Vada\vada.db` |
//! | macOS | `~/Library/Application Support/Vada/vada.db` |
//! | Linux | `~/.local/share/Vada/vada.db` |
//!
//! ## 连接特性
//! - 启用 WAL 模式（多进程并发读，写互斥）
//! - busy_timeout = 5000ms（被 Vada.exe 锁时等待）
//! - sea-orm 异步连接（`Arc<DatabaseConnection>`）

use std::path::{Path, PathBuf};
use std::sync::Arc;

use sea_orm::{ConnectionTrait, Database, DatabaseConnection, DbBackend, Statement};

use crate::cli::error::{CliError, CliResult};

/// Tauri 应用 ID（与 `tauri.conf.json` 一致，用于应用元数据，非默认数据目录）
pub const APP_ID: &str = "com.vada.studio";

/// T-3017 / v2.11.10：默认数据目录名（与 `paths.rs::resolve_data_dir` 保持一致）
///
/// 为什么不用 `APP_ID`？
/// - 原实现把 `com.vada.studio` 作为本地数据目录名 → `AppData\Local\com.vada.studio\`
/// - 该路径被 Tauri 同时用于 EBWebView 缓存、Crashpad 转储等非业务数据，定位/备份不直观
/// - 现统一改为 Roaming AppData 下的 `Vada` 目录，与主程序 `paths.rs` 完全对齐
const DEFAULT_DATA_DIR_NAME: &str = "Vada";

/// 数据库文件名
pub const DB_FILE_NAME: &str = "vada.db";

/// 默认数据目录（跨平台，T-3017 / v2.11.10 改用 Roaming + "Vada"）
pub fn default_data_dir() -> PathBuf {
    // T-3017：从 `data_local_dir()` 改用 `data_dir()`（Windows 上是 Roaming AppData）
    // - 与 Vada.exe 的 `paths.rs::resolve_data_dir` 走同一根目录
    // - 避免与 Tauri 的 EBWebView 缓存（仍在 Local AppData/com.vada.studio）混在一起
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(DEFAULT_DATA_DIR_NAME)
}

/// 默认 DB 路径
pub fn default_db_path() -> PathBuf {
    default_data_dir().join(DB_FILE_NAME)
}

/// 解析 DB 路径
///
/// ## 优先级
/// 1. `cli_override`（来自 `--db-path`）
/// 2. `VADA_DB_PATH` 环境变量
/// 3. `default_db_path()`
pub fn resolve_db_path(cli_override: Option<String>) -> CliResult<PathBuf> {
    // 1. CLI 参数
    if let Some(p) = cli_override {
        return Ok(PathBuf::from(p));
    }

    // 2. 环境变量
    if let Ok(p) = std::env::var("VADA_DB_PATH") {
        if !p.trim().is_empty() {
            return Ok(PathBuf::from(p));
        }
    }

    // 3. 默认路径
    Ok(default_db_path())
}

/// 初始化 sea-orm 连接
///
/// ## 行为
/// - 父目录不存在则创建
/// - DB 文件不存在则创建（`mode=rwc`）
/// - 启用 WAL 模式 + busy_timeout（防御性，确保 CLI 单独运行时也有这些 PRAGMA）
///
/// ## 失败模式
/// - 父目录创建失败 → `CliError::DbNotFound` + 提示信息
/// - DB 连接失败 → `CliError::Db`（含 sea-orm 错误）
pub async fn connect(db_path: &Path) -> CliResult<Arc<DatabaseConnection>> {
    // 1. 父目录
    if let Some(parent) = db_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|_e| CliError::DbNotFound {
                path: db_path.to_path_buf(),
            })?;
        }
    }

    // 2. 连接
    let url = format!("sqlite://{}?mode=rwc", db_path.display());
    let db = Database::connect(&url)
        .await
        .map_err(|_e| CliError::DbNotFound {
            path: db_path.to_path_buf(),
        })?;

    // 3. 启用 PRAGMA（防御性，Vada.exe 通常已启用，但 CLI 可能单独运行）
    enable_pragmas(&db).await?;

    Ok(Arc::new(db))
}

/// 在 sea-orm 连接上启用 SQLite PRAGMA
///
/// 必须在每个连接上设置（SQLite 的 PRAGMA 是连接级）
async fn enable_pragmas(db: &DatabaseConnection) -> CliResult<()> {
    // WAL 模式：多进程并发读
    db.execute(Statement::from_string(
        DbBackend::Sqlite,
        "PRAGMA journal_mode = WAL;".to_string(),
    ))
    .await?;

    // 写等待超时 5 秒（避免立即返回 SQLITE_BUSY）
    db.execute(Statement::from_string(
        DbBackend::Sqlite,
        "PRAGMA busy_timeout = 5000;".to_string(),
    ))
    .await?;

    // 外键约束
    db.execute(Statement::from_string(
        DbBackend::Sqlite,
        "PRAGMA foreign_keys = ON;".to_string(),
    ))
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    //! DB 路径解析测试：因环境变量是进程级共享，必须串行化避免互相干扰。
    //! 使用 `static ENV_LOCK: Mutex<()>` 强制单线程执行。

    use super::*;
    use std::sync::Mutex;

    /// 环境变量互斥锁（确保 4 个 resolve_db_path_* 测试串行执行）
    static ENV_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn default_db_path_ends_with_vada_db() {
        let p = default_db_path();
        assert_eq!(p.file_name().and_then(|s| s.to_str()), Some("vada.db"));
        // T-3017 / v2.11.10：默认路径应在 Roaming AppData 下的 "Vada" 目录
        assert!(
            p.to_string_lossy().contains("Vada"),
            "默认路径应包含 Vada 目录名，实际: {p:?}"
        );
        // T-3017：不再使用 com.vada.studio 作为目录名（避免与 Tauri EBWebView 混在一起）
        assert!(
            !p.to_string_lossy().contains("com.vada.studio"),
            "默认路径不应再含 com.vada.studio，实际: {p:?}"
        );
    }

    #[test]
    fn resolve_db_path_prefers_cli_override() {
        let _guard = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let override_path = "/custom/path/test.db".to_string();
        unsafe {
            std::env::set_var("VADA_DB_PATH", "/env/path/test.db");
        }
        let resolved = resolve_db_path(Some(override_path.clone())).unwrap();
        assert_eq!(resolved, PathBuf::from(override_path));
        unsafe {
            std::env::remove_var("VADA_DB_PATH");
        }
    }

    #[test]
    fn resolve_db_path_falls_back_to_env_var() {
        let _guard = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        unsafe {
            std::env::set_var("VADA_DB_PATH", "/env/test.db");
        }
        let resolved = resolve_db_path(None).unwrap();
        assert_eq!(resolved, PathBuf::from("/env/test.db"));
        unsafe {
            std::env::remove_var("VADA_DB_PATH");
        }
    }

    #[test]
    fn resolve_db_path_falls_back_to_default() {
        let _guard = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        unsafe {
            std::env::remove_var("VADA_DB_PATH");
        }
        let resolved = resolve_db_path(None).unwrap();
        assert_eq!(resolved, default_db_path());
    }

    #[test]
    fn resolve_db_path_ignores_empty_env_var() {
        let _guard = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        unsafe {
            std::env::set_var("VADA_DB_PATH", "");
        }
        let resolved = resolve_db_path(None).unwrap();
        assert_eq!(resolved, default_db_path());
        unsafe {
            std::env::remove_var("VADA_DB_PATH");
        }
    }

    #[tokio::test]
    async fn connect_creates_file_if_not_exists() {
        // 用临时目录测试
        let tmp = std::env::temp_dir().join(format!("vada-cli-test-{}", uuid::Uuid::new_v4()));
        let db_path = tmp.join("vada.db");

        // 文件不应存在
        assert!(!db_path.exists());

        // 连接（应自动创建）
        let _db = connect(&db_path).await.expect("应能创建新 DB");

        // 文件现在应存在
        assert!(db_path.exists(), "连接后 DB 文件应被创建");

        // 清理
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
