//! v2.10.0：sub_task 子命令（T-2026 真实逻辑）
//!
//! ## 命令
//! - `vada sub-task list <task_id>`
//! - `vada sub-task create --task <id> --title <t>`
//! - `vada sub-task update <id> [--title] [--completed true|false] [--sort-order N]`
//! - `vada sub-task toggle <id>`
//! - `vada sub-task delete <id> [--yes]`

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::sub_task::{SubTask, SubTaskInput, SubTaskUpdate};
use crate::services::sub_task_service::SubTaskService;

/// sub_task 子命令动作
#[derive(Subcommand, Debug)]
pub enum SubTaskAction {
    /// 列出任务的所有子任务
    List {
        /// 所属任务 ID
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        task: String,
    },
    /// 创建子任务
    Create(CreateArgs),
    /// 更新子任务
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
        /// 标记完成 / 重开
        #[arg(long)]
        completed: Option<bool>,
        /// 排序
        #[arg(long)]
        sort_order: Option<i32>,
    },
    /// 切换完成状态
    Toggle {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 删除子任务
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
}

/// sub_task create 参数
#[derive(Args, Debug, Clone)]
pub struct CreateArgs {
    /// 所属任务 ID
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub task: Option<String>,
    /// 子任务标题
    #[arg(long)]
    pub title: Option<String>,
}

/// sub_task 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: SubTaskAction,
) -> Result<()> {
    let svc = SubTaskService::new(db.clone());

    match action {
        SubTaskAction::List { task } => cmd_list(&svc, output, &task).await,
        SubTaskAction::Create(args) => cmd_create(&svc, output, args).await,
        SubTaskAction::Update {
            id,
            args,
            completed,
            sort_order,
        } => cmd_update(&svc, output, &id, args, completed, sort_order).await,
        SubTaskAction::Toggle { id } => cmd_toggle(&svc, output, &id).await,
        SubTaskAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
    }
}

async fn cmd_list(
    svc: &SubTaskService,
    output: &Output,
    task_id: &str,
) -> Result<()> {
    let items = svc.list(task_id).await.map_err(CliError::from)?;
    print_sub_tasks(output, &items);
    Ok(())
}

async fn cmd_create(
    svc: &SubTaskService,
    output: &Output,
    args: CreateArgs,
) -> Result<()> {
    let task_id = args
        .task
        .ok_or_else(|| CliError::Arg("--task 必填".into()))?;
    let title = args
        .title
        .ok_or_else(|| CliError::Arg("--title 必填".into()))?;
    let input = SubTaskInput { task_id, title };
    let st = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&st);
    } else {
        output.success(&format!("已创建子任务: {} ({})", st.title, st.id));
    }
    Ok(())
}

async fn cmd_update(
    svc: &SubTaskService,
    output: &Output,
    id: &str,
    args: CreateArgs,
    completed: Option<bool>,
    sort_order: Option<i32>,
) -> Result<()> {
    let upd = SubTaskUpdate {
        title: args.title,
        is_completed: completed,
        sort_order,
    };
    let st = svc.update(id, upd).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&st);
    } else {
        output.success(&format!("已更新子任务: {} ({})", st.title, st.id));
    }
    Ok(())
}

async fn cmd_toggle(
    svc: &SubTaskService,
    output: &Output,
    id: &str,
) -> Result<()> {
    let st = svc.toggle_complete(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&st);
    } else {
        output.success(&format!(
            "已切换子任务: {} → {} ({})",
            st.title,
            if st.is_completed { "完成" } else { "未完成" },
            st.id
        ));
    }
    Ok(())
}

async fn cmd_delete(
    svc: &SubTaskService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!("已删除子任务 {id}"));
    Ok(())
}

fn print_sub_tasks(output: &Output, items: &[SubTask]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|s| {
            vec![
                s.id.chars().take(8).collect::<String>() + "…",
                if s.is_completed { "✓" } else { "—" }.into(),
                s.title.clone(),
                s.sort_order.to_string(),
                s.task_id.chars().take(8).collect::<String>() + "…",
            ]
        })
        .collect();
    output.print_table(&["ID", "已完成", "标题", "顺序", "所属任务"], &rows);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, sub_task as sub_task_entity, task};
    use sea_orm::{ActiveModelTrait, ConnectionTrait, DbBackend, Schema, Set};
    use crate::utils::id::{new_uuid, now_iso};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmts = [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(task::Entity),
            schema.create_table_from_entity(sub_task_entity::Entity),
        ];
        for stmt in stmts {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_task(db: &DatabaseConnection) -> String {
        let id = new_uuid();
        let now = now_iso();
        task::ActiveModel {
            id: Set(id.clone()),
            project_id: Set(None),
            title: Set("P".to_string()),
            description: Set(None),
            priority: Set(2),
            status: Set("short_term".to_string()),
            due_date: Set(None),
            started_at: Set(Some(now.clone())),
            completed_at: Set(None),
            estimated_minutes: Set(None),
            actual_minutes: Set(0),
            is_favorite: Set(0),
            inbox: Set(1),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            // v2.18.0：deleted_at = None（未软删除）
            deleted_at: Set(None),
            // v2.20.0：sort_order = 0（测试种子数据）
            sort_order: Set(0),
            progress: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        id
    }

    #[tokio::test]
    async fn create_and_toggle() {
        let db = build_test_db().await;
        let task_id = seed_task(&db).await;
        let svc = SubTaskService::new(db);
        let st = svc
            .create(SubTaskInput {
                task_id: task_id.clone(),
                title: "子项 1".to_string(),
            })
            .await
            .unwrap();
        assert!(!st.is_completed);
        let toggled = svc.toggle_complete(&st.id).await.unwrap();
        assert!(toggled.is_completed);
    }
}
