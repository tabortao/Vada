//! v2.10.0：tag 子命令（T-2025 真实逻辑）
//!
//! ## 命令
//! - `vada tag list`
//! - `vada tag create --name <n> [--color #RRGGBB] [--scope task] [--icon <emoji>] [--parent <tag_id>]`
//! - `vada tag update <id> [--name] [--color] [--icon] [--parent] [--pinned]`
//! - `vada tag delete <id> [--yes]`

use std::sync::Arc;

use anyhow::Result;
use clap::Args;
use clap::Subcommand;
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::tag::{Tag, TagInput, TagUpdate};
use crate::services::tag_service::TagService;

/// tag 子命令动作
#[derive(Subcommand, Debug)]
pub enum TagAction {
    /// 列出所有标签
    List,
    /// 创建标签
    Create(CreateArgs),
    /// 更新标签
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
        /// 是否置顶
        #[arg(long)]
        pinned: Option<bool>,
    },
    /// 删除标签
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
}

/// tag create / update 参数
#[derive(Args, Debug, Clone)]
pub struct CreateArgs {
    /// 标签名
    #[arg(long)]
    pub name: Option<String>,
    /// 颜色（#RRGGBB）
    #[arg(long, default_value = "#5B5BD6")]
    pub color: String,
    /// 作用域
    #[arg(long, default_value = "task")]
    pub scope: String,
    /// emoji 图标
    #[arg(long)]
    pub icon: Option<String>,
    /// 父级标签 ID（二级标签）
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub parent: Option<String>,
    /// 排序
    #[arg(long)]
    pub sort_order: Option<i32>,
}

/// tag 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: TagAction,
) -> Result<()> {
    let svc = TagService::new(db.clone());

    match action {
        TagAction::List => cmd_list(&svc, output).await,
        TagAction::Create(args) => cmd_create(&svc, output, args).await,
        TagAction::Update {
            id,
            args,
            pinned,
        } => cmd_update(&svc, output, &id, args, pinned).await,
        TagAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
    }
}

async fn cmd_list(svc: &TagService, output: &Output) -> Result<()> {
    let tags = svc.list().await.map_err(CliError::from)?;
    print_tags(output, &tags);
    Ok(())
}

async fn cmd_create(svc: &TagService, output: &Output, args: CreateArgs) -> Result<()> {
    let name = args
        .name
        .ok_or_else(|| CliError::Arg("--name 必填".into()))?;
    let input = TagInput {
        name,
        color: args.color,
        scope: args.scope,
        icon: args.icon,
        parent_id: args.parent,
        sort_order: args.sort_order,
        pinned: None,
    };
    let t = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已创建标签: {} ({})", t.name, t.id));
    }
    Ok(())
}

async fn cmd_update(
    svc: &TagService,
    output: &Output,
    id: &str,
    args: CreateArgs,
    pinned: Option<bool>,
) -> Result<()> {
    let upd = TagUpdate {
        name: args.name,
        color: if args.color.is_empty() { None } else { Some(args.color) },
        icon: Some(args.icon), // 双 Option 风格
        parent_id: Some(args.parent), // Some(None) = 清空父级
        sort_order: args.sort_order,
        pinned,
    };
    let t = svc.update(id, upd).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已更新标签: {} ({})", t.name, t.id));
    }
    Ok(())
}

async fn cmd_delete(
    svc: &TagService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!("已删除标签 {id}"));
    Ok(())
}

fn print_tags(output: &Output, tags: &[Tag]) {
    let rows: Vec<Vec<String>> = tags
        .iter()
        .map(|t| {
            vec![
                t.id.chars().take(8).collect::<String>() + "…",
                t.icon.clone().unwrap_or_default(),
                t.name.clone(),
                t.color.clone(),
                t.scope.clone(),
                t.parent_id
                    .as_ref()
                    .map(|p| p.chars().take(8).collect::<String>() + "…")
                    .unwrap_or_else(|| "—".into()),
                t.sort_order.to_string(),
                if t.pinned != 0 { "✓" } else { "—" }.into(),
                t.child_count.to_string(),
            ]
        })
        .collect();
    output.print_table(
        &["ID", "图标", "名称", "颜色", "scope", "父标签", "顺序", "置顶", "子数"],
        &rows,
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::tag;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmt = schema.create_table_from_entity(tag::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        Arc::new(db)
    }

    #[tokio::test]
    async fn create_root_and_child() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let root = svc
            .create(TagInput {
                name: "工作".to_string(),
                color: "#5B5BD6".to_string(),
                scope: "task".to_string(),
                icon: None,
                parent_id: None,
                sort_order: None,
                pinned: None,
            })
            .await
            .unwrap();
        let child = svc
            .create(TagInput {
                name: "编码".to_string(),
                color: "#5B5BD6".to_string(),
                scope: "task".to_string(),
                icon: None,
                parent_id: Some(root.id.clone()),
                sort_order: None,
                pinned: None,
            })
            .await
            .unwrap();
        assert_eq!(child.parent_id.as_deref(), Some(root.id.as_str()));
    }
}
