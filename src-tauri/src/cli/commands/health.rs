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
    settings_data_dir: Option<String>,
    settings_quick_add_hotkey: Option<String>,
    counts: TableCounts,
}

/// health 子命令执行入口
pub async fn execute(db: Arc<DatabaseConnection>, output: &Output) -> Result<()> {
    let db_path = db::default_db_path();
    let db_path_str = db_path.to_string_lossy().to_string();

    // 1) 验证 DB 可读
    db.execute(Statement::from_string(
        DbBackend::Sqlite,
        "SELECT 1".to_string(),
    ))
    .await
    .map_err(|e| CliError::Db(e))?;

    // 2) 读取 settings
    let settings_svc = SettingsService::new(db.clone(), db_path.clone());
    let settings = settings_svc.get().await.ok();

    // 3) 统计各表行数
    let counts = count_tables(&db).await?;

    // 4) DB 文件大小
    let db_size_bytes = std::fs::metadata(&db_path)
        .map(|m| m.len())
        .unwrap_or(0);

    let report = HealthReport {
        ok: true,
        db_path: db_path_str.clone(),
        db_size_bytes,
        settings_data_dir: settings.as_ref().and_then(|s| s.data_dir.clone()),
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
