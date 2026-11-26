//! v2.10.0：health 子命令（T-2022 真实逻辑）
//!
//! ## 命令
//! `vada health [--json]`
//!
//! ## 输出
//! - 人类可读：DB 路径 + 设置 + 8 资源表行数
//! - `--json`：结构化 JSON
//!
//! ## 验证
//! - DB 可读（执行 `SELECT 1`）
//! - settings 存在且能解析
//! - 8 资源表均能 count

use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::Result;
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde::Serialize;

use crate::cli::output::Output;
use crate::cli::{db, error::CliError};
use crate::services::settings_service::SettingsService;

/// 各资源表的行数
#[derive(Debug, Clone, Serialize)]
struct TableCounts {
    projects: i64,
    tasks: i64,
    tags: i64,
    sub_tasks: i64,
    project_notes: i64,
    project_reviews: i64,
    payment_nodes: i64,
    task_statuses: i64,
}

/// health 报告
#[derive(Debug, Clone, Serialize)]
struct HealthReport {
    ok: bool,
    db_path: String,
    db_size_bytes: u64,
    /// v2.11.13：从 settings 表读出的 data_dir（v2.11.10 之前可能存了旧版 `com.vada.studio` 路径，
    /// 已被 `SettingsService::get()` 自动迁移；正常情况下与 `runtime_data_dir` 一致）
    settings_data_dir: Option<String>,
    /// v2.11.13：CLI 解析的运行时默认 data_dir（与 Vada.exe 共享同一逻辑）
    runtime_data_dir: String,
    settings_quick_add_hotkey: Option<String>,
    counts: TableCounts,
}

/// 依据**实际连接**的 DB 路径推导报告中的路径字段（v2.30.8 · P1）
///
/// ## 输入
/// - `db_path`：本次 CLI 实际打开（`--db-path` / `VADA_DB_PATH` / 默认）的 SQLite 文件路径
///
/// ## 输出
/// - `db_path` 字符串（与连接一致）
/// - `data_dir`：DB 文件所在目录（settings / 项目文件夹的实际落盘位置）；
///   相对路径无父目录时回退 [db::default_data_dir]
///
/// ## 为什么不再用 `default_db_path()`
/// 旧实现无论 `--db-path` 指向哪里都打印默认库路径，导致路径 / 大小 / 行数互相矛盾。
fn resolve_report_paths(db_path: &Path) -> (String, PathBuf) {
    let db_path_str = db_path.to_string_lossy().to_string();
    let data_dir = db_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(|p| p.to_path_buf())
        .unwrap_or_else(db::default_data_dir);
    (db_path_str, data_dir)
}

/// health 子命令执行入口
///
/// `db_path` 必须是 `bin/vada.rs` 实际建立连接所用的路径（`--db-path` 生效后），
/// 保证 `db_path` / `db_size_bytes` / `settings_data_dir` / `runtime_data_dir` 与实际库一致。
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    db_path: &Path,
) -> Result<()> {
    let (db_path_str, data_dir) = resolve_report_paths(db_path);

    // 1) 验证 DB 可读
    db.execute(Statement::from_string(
        DbBackend::Sqlite,
        "SELECT 1".to_string(),
    ))
    .await
    .map_err(|e| CliError::Db(e))?;

    // 2) 读取 settings
    // v2.11.13：data_dir 参数必须传父目录（不带 vada.db 后缀），
    // 否则 SettingsService 自动迁移会把父目录推断为「vada.db」目录
    let settings_svc = SettingsService::new(db.clone(), data_dir.clone());
    // v2.11.13：调 get() 会自动迁移旧版 data_dir 路径（见 SettingsService 实现）
    let settings = settings_svc.get().await.ok();

    // 3) 统计各表行数
    let counts = count_tables(&db).await?;

    // 4) DB 文件大小（按实际连接路径统计，P1）
    let db_size_bytes = std::fs::metadata(db_path)
        .map(|m| m.len())
        .unwrap_or(0);

    let report = HealthReport {
        ok: true,
        db_path: db_path_str.clone(),
        db_size_bytes,
        settings_data_dir: settings.as_ref().and_then(|s| s.data_dir.clone()),
        // P1：与实际 DB 同目录，不再固定输出默认目录
        runtime_data_dir: data_dir.to_string_lossy().to_string(),
        settings_quick_add_hotkey: settings
            .as_ref()
            .and_then(|s| s.quick_add_hotkey.clone()),
        counts,
    };

    if output.is_json() {
        output.print_json(&report);
    } else {
        println!("✅ Vada DB 可访问");
        println!("  DB 路径: {}", report.db_path);
        println!(
            "  DB 大小: {} ({:.2} MB)",
            report.db_size_bytes,
            report.db_size_bytes as f64 / 1024.0 / 1024.0
        );
        if let Some(dir) = &report.settings_data_dir {
            println!("  设置 data_dir: {dir}");
        }
        // v2.11.13：始终显示 CLI 解析的运行时默认 data_dir，便于核对
        println!("  运行时 data_dir: {}", report.runtime_data_dir);
        if let Some(hk) = &report.settings_quick_add_hotkey {
            println!("  快捷键: {hk}");
        }
        println!("  表行数:");
        let rows = vec![
            vec![
                "projects".to_string(),
                report.counts.projects.to_string(),
            ],
            vec!["tasks".to_string(), report.counts.tasks.to_string()],
            vec!["tags".to_string(), report.counts.tags.to_string()],
            vec![
                "sub_tasks".to_string(),
                report.counts.sub_tasks.to_string(),
            ],
            vec![
                "project_notes".to_string(),
                report.counts.project_notes.to_string(),
            ],
            vec![
                "project_reviews".to_string(),
                report.counts.project_reviews.to_string(),
            ],
            vec![
                "payment_nodes".to_string(),
                report.counts.payment_nodes.to_string(),
            ],
            vec![
                "task_statuses".to_string(),
                report.counts.task_statuses.to_string(),
            ],
        ];
        output.print_table(&["表", "行数"], &rows);
    }

    Ok(())
}

/// 统计各表行数（单次查询批量返回）
async fn count_tables(db: &DatabaseConnection) -> Result<TableCounts> {
    let stmt = Statement::from_string(
        DbBackend::Sqlite,
        "SELECT \
            (SELECT COUNT(*) FROM projects) AS projects, \
            (SELECT COUNT(*) FROM tasks) AS tasks, \
            (SELECT COUNT(*) FROM tags) AS tags, \
            (SELECT COUNT(*) FROM sub_tasks) AS sub_tasks, \
            (SELECT COUNT(*) FROM project_notes) AS project_notes, \
            (SELECT COUNT(*) FROM project_reviews) AS project_reviews, \
            (SELECT COUNT(*) FROM payment_nodes) AS payment_nodes, \
            (SELECT COUNT(*) FROM task_statuses) AS task_statuses"
            .to_string(),
    );

    let row = db
        .query_one(stmt)
        .await
        .map_err(CliError::Db)?
        .ok_or_else(|| CliError::Service("count_tables 返回空行".into()))?;

    Ok(TableCounts {
        projects: row.try_get_by::<i64, _>("projects").unwrap_or(0),
        tasks: row.try_get_by::<i64, _>("tasks").unwrap_or(0),
        tags: row.try_get_by::<i64, _>("tags").unwrap_or(0),
        sub_tasks: row.try_get_by::<i64, _>("sub_tasks").unwrap_or(0),
        project_notes: row.try_get_by::<i64, _>("project_notes").unwrap_or(0),
        project_reviews: row.try_get_by::<i64, _>("project_reviews").unwrap_or(0),
        payment_nodes: row.try_get_by::<i64, _>("payment_nodes").unwrap_or(0),
        task_statuses: row.try_get_by::<i64, _>("task_statuses").unwrap_or(0),
    })
}

#[cfg(test)]
mod tests {
    //! P1 回归：health 报告的路径字段必须跟随实际连接的 DB 路径。

    use super::*;

    #[test]
    fn report_paths_follow_actual_db_path() {
        // 模拟 --db-path 指向临时库
        let custom = Path::new("/tmp/vada-p1-test/vada.db");
        let (db_str, data_dir) = resolve_report_paths(custom);
        assert_eq!(db_str, custom.to_string_lossy());
        assert_eq!(data_dir, PathBuf::from("/tmp/vada-p1-test"));
        // 不应再回退到默认数据目录
        assert_ne!(data_dir, db::default_data_dir());
    }

    #[test]
    fn report_paths_fallback_when_no_parent_dir() {
        // 相对文件名（无父目录）→ 回退默认数据目录
        let (_, data_dir) = resolve_report_paths(Path::new("vada.db"));
        assert_eq!(data_dir, db::default_data_dir());
    }

    #[test]
    fn report_paths_keep_windows_style_path() {
        // Windows 绝对路径：目录部分应与 db 文件同目录
        let (db_str, data_dir) =
            resolve_report_paths(Path::new(r"C:\Users\me\AppData\Roaming\Vada\vada.db"));
        assert!(db_str.ends_with("vada.db"));
        assert_eq!(data_dir, PathBuf::from(r"C:\Users\me\AppData\Roaming\Vada"));
    }
}
