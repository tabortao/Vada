//! v2.10.0：project_note 子命令（T-2027 真实逻辑）
//!
//! ## 命令
//! - `vada note list [--project <id>]`
//! - `vada note get <id>`
//! - `vada note create --project <id> --content <text>`
//! - `vada note update <id> --content <text>`
//! - `vada note delete <id> [--yes]`

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::project_note::{ProjectNote, ProjectNoteFilter, ProjectNoteInput};
use crate::services::project_note_service::ProjectNoteService;

/// note 子命令动作
#[derive(Subcommand, Debug)]
pub enum NoteAction {
    /// 列出备注
    List {
        /// 按项目过滤
        #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
        project: Option<String>,
    },
    /// 获取备注详情
    Get {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 创建备注
    Create(CreateArgs),
    /// 更新备注
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
    },
    /// 删除备注
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
}

/// note create / update 参数
#[derive(Args, Debug, Clone)]
pub struct CreateArgs {
    /// 所属项目 ID
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub project: Option<String>,
    /// 备注内容
    #[arg(long)]
    pub content: Option<String>,
}

/// note 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: NoteAction,
) -> Result<()> {
    let svc = ProjectNoteService::new(db.clone());

    match action {
        NoteAction::List { project } => cmd_list(&svc, output, project).await,
        NoteAction::Get { id } => cmd_get(&svc, output, &id).await,
        NoteAction::Create(args) => cmd_create(&svc, output, args).await,
        NoteAction::Update { id, args } => cmd_update(&svc, output, &id, args).await,
        NoteAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
    }
}

async fn cmd_list(
    svc: &ProjectNoteService,
    output: &Output,
    project: Option<String>,
) -> Result<()> {
    let filter = ProjectNoteFilter { project_id: project };
    let items = svc.list(filter).await.map_err(CliError::from)?;
    print_notes(output, &items);
    Ok(())
}

async fn cmd_get(
    svc: &ProjectNoteService,
    output: &Output,
    id: &str,
) -> Result<()> {
    let n = svc.get(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        use comfy_table::{Row, Table};
        let mut t = Table::new();
        t.set_header(vec!["字段", "值"]);
        t.add_row(Row::from(vec!["ID", n.id.as_str()]));
        t.add_row(Row::from(vec!["项目", n.project_id.as_str()]));
        t.add_row(Row::from(vec!["内容", n.content.as_str()]));
        t.add_row(Row::from(vec!["创建", n.created_at.as_str()]));
        t.add_row(Row::from(vec!["更新", n.updated_at.as_str()]));
        println!("{t}");
    }
    Ok(())
}

async fn cmd_create(
    svc: &ProjectNoteService,
    output: &Output,
    args: CreateArgs,
) -> Result<()> {
    let project_id = args
        .project
        .ok_or_else(|| CliError::Arg("--project 必填".into()))?;
    let content = args
        .content
        .ok_or_else(|| CliError::Arg("--content 必填".into()))?;
    let input = ProjectNoteInput { project_id, content };
    let n = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        output.success(&format!("已创建备注 ({})", n.id));
    }
    Ok(())
}

async fn cmd_update(
    svc: &ProjectNoteService,
    output: &Output,
    id: &str,
    args: CreateArgs,
) -> Result<()> {
    let project_id = args
        .project
        .ok_or_else(|| CliError::Arg("--project 必填".into()))?;
    let content = args
        .content
        .ok_or_else(|| CliError::Arg("--content 必填".into()))?;
    let input = ProjectNoteInput { project_id, content };
    let n = svc.update(id, input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        output.success(&format!("已更新备注 ({})", n.id));
    }
    Ok(())
}

async fn cmd_delete(
    svc: &ProjectNoteService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!("已删除备注 {id}"));
    Ok(())
}

fn print_notes(output: &Output, items: &[ProjectNote]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|n| {
            vec![
                n.id.chars().take(8).collect::<String>() + "…",
                n.project_id.chars().take(8).collect::<String>() + "…",
                truncate(&n.content, 60),
                n.created_at.clone(),
            ]
        })
        .collect();
    output.print_table(&["ID", "项目", "内容（截断）", "创建"], &rows);
}

fn truncate(s: &str, max: usize) -> String {
    let s = s.replace('\n', " ");
    if s.chars().count() > max {
        let cut: String = s.chars().take(max).collect();
        format!("{cut}…")
    } else {
        s
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, project_note};
    use sea_orm::{ActiveModelTrait, ConnectionTrait, DbBackend, Schema, Set};
    use crate::utils::id::{new_uuid, now_iso};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(project_note::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_project(db: &DatabaseConnection) -> String {
        let id = new_uuid();
        let now = now_iso();
        project::ActiveModel {
            id: Set(id.clone()),
            name: Set("测试项目".to_string()),
            code: Set(None),
            project_type: Set("other".to_string()),
            phase: Set("pre_consult".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set("/tmp/test".to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        id
    }

    #[tokio::test]
    async fn create_via_service() {
        let db = build_test_db().await;
        let pid = seed_project(&db).await;
        let svc = ProjectNoteService::new(db);
        let n = svc
            .create(ProjectNoteInput {
                project_id: pid,
                content: "Hello".to_string(),
            })
            .await
            .unwrap();
        assert_eq!(n.content, "Hello");
    }
}
