//! v2.10.0：review 子命令（T-2028 真实逻辑）
//!
//! ## 命令
//! - `vada review list [--project <id>]`
//! - `vada review get <id>`
//! - `vada review create --project <id> --title <t> [--content <c>] [--mood <m>]`
//! - `vada review update <id> [--title] [--content] [--mood]`
//! - `vada review delete <id> [--yes]`

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::project_review::{ProjectReview, ProjectReviewFilter, ProjectReviewInput};
use crate::services::project_review_service::ProjectReviewService;

/// review 子命令动作
#[derive(Subcommand, Debug)]
pub enum ReviewAction {
    /// 列出复盘
    List {
        /// 按项目过滤
        #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
        project: Option<String>,
    },
    /// 获取复盘详情
    Get {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 创建复盘
    Create(CreateArgs),
    /// 更新复盘
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
    },
    /// 删除复盘
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
}

/// review create / update 参数
#[derive(Args, Debug, Clone, Default)]
pub struct CreateArgs {
    /// 所属项目 ID
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub project: Option<String>,
    /// 复盘标题
    #[arg(long)]
    pub title: Option<String>,
    /// 复盘内容
    #[arg(long)]
    pub content: Option<String>,
    /// 心情（good / neutral / tired 等任意字符串）
    #[arg(long)]
    pub mood: Option<String>,
}

/// review 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: ReviewAction,
) -> Result<()> {
    let svc = ProjectReviewService::new(db.clone());

    match action {
        ReviewAction::List { project } => cmd_list(&svc, output, project).await,
        ReviewAction::Get { id } => cmd_get(&svc, output, &id).await,
        ReviewAction::Create(args) => cmd_create(&svc, output, args).await,
        ReviewAction::Update { id, args } => cmd_update(&svc, output, &id, args).await,
        ReviewAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
    }
}

async fn cmd_list(
    svc: &ProjectReviewService,
    output: &Output,
    project: Option<String>,
) -> Result<()> {
    let filter = ProjectReviewFilter { project_id: project };
    let items = svc.list(filter).await.map_err(CliError::from)?;
    print_reviews(output, &items);
    Ok(())
}

async fn cmd_get(
    svc: &ProjectReviewService,
    output: &Output,
    id: &str,
) -> Result<()> {
    let r = svc.get(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&r);
    } else {
        use comfy_table::{Row, Table};
        let mut t = Table::new();
        t.set_header(vec!["字段", "值"]);
        t.add_row(Row::from(vec!["ID", r.id.as_str()]));
        t.add_row(Row::from(vec!["项目", r.project_id.as_str()]));
        t.add_row(Row::from(vec!["标题", r.title.as_str()]));
        t.add_row(Row::from(vec!["内容", r.content.as_str()]));
        t.add_row(Row::from(vec![
            "心情",
            r.mood.as_deref().unwrap_or("—"),
        ]));
        t.add_row(Row::from(vec!["创建", r.created_at.as_str()]));
        t.add_row(Row::from(vec!["更新", r.updated_at.as_str()]));
        println!("{t}");
    }
    Ok(())
}

async fn cmd_create(
    svc: &ProjectReviewService,
    output: &Output,
    args: CreateArgs,
) -> Result<()> {
    let project_id = args
        .project
        .ok_or_else(|| CliError::Arg("--project 必填".into()))?;
    let title = args
        .title
        .ok_or_else(|| CliError::Arg("--title 必填".into()))?;
    let content = args.content.unwrap_or_default();
    let input = ProjectReviewInput {
        project_id,
        title,
        content,
        mood: args.mood,
    };
    let r = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&r);
    } else {
        output.success(&format!("已创建复盘: {} ({})", r.title, r.id));
    }
    Ok(())
}

async fn cmd_update(
    svc: &ProjectReviewService,
    output: &Output,
    id: &str,
    args: CreateArgs,
) -> Result<()> {
    // 更新需要保留 project_id（service 要求非空），因此需要先 get
    let current = svc.get(id).await.map_err(CliError::from)?;
    let project_id = args.project.unwrap_or_else(|| current.project_id.clone());
    let title = args.title.unwrap_or_else(|| current.title.clone());
    let content = args.content.unwrap_or_else(|| current.content.clone());
    let mood = args.mood.or(current.mood);
    let input = ProjectReviewInput {
        project_id,
        title,
        content,
        mood,
    };
    let r = svc.update(id, input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&r);
    } else {
        output.success(&format!("已更新复盘: {} ({})", r.title, r.id));
    }
    Ok(())
}

async fn cmd_delete(
    svc: &ProjectReviewService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!("已删除复盘 {id}"));
    Ok(())
}

fn print_reviews(output: &Output, items: &[ProjectReview]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|r| {
            vec![
                r.id.chars().take(8).collect::<String>() + "…",
                r.project_id.chars().take(8).collect::<String>() + "…",
                r.title.clone(),
                truncate(&r.content, 60),
                r.mood.clone().unwrap_or_else(|| "—".into()),
                r.created_at.clone(),
            ]
        })
        .collect();
    output.print_table(
        &["ID", "项目", "标题", "内容（截断）", "心情", "创建"],
        &rows,
    );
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
    use crate::db::entities::{project, project_review};
    use sea_orm::{ActiveModelTrait, ConnectionTrait, DbBackend, Schema, Set};
    use crate::utils::id::{new_uuid, now_iso};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(project_review::Entity),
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
        let svc = ProjectReviewService::new(db);
        let r = svc
            .create(ProjectReviewInput {
                project_id: pid,
                title: "复盘标题".to_string(),
                content: "复盘内容".to_string(),
                mood: Some("good".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(r.title, "复盘标题");
        assert_eq!(r.mood.as_deref(), Some("good"));
    }
}
