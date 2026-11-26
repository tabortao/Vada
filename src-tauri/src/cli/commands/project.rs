//! v2.10.0：project 子命令（T-2023 真实逻辑）
//!
//! ## 命令
//! - `vada project list [--include-archived] [--search <text>]`
//! - `vada project get <id>`
//! - `vada project create --name <name> --type <t> --phase <p> [--code] [--client] [--color] [--notes] [--start YYYY-MM-DD] [--end YYYY-MM-DD] [--thumbnail <path>]`
//! - `vada project update <id> [...]`
//! - `vada project delete <id> [--yes] [--with-folder]`
//! - `vada project archive <id>`
//! - `vada project unarchive <id>`
//! - `vada project reorder --items <id1:order1,id2:order2,...>` — v2.25.0：批量重排（拖拽同步）
//!
//! ## 数据目录解析
//! 1. settings.data_dir（用户在 Vada 设置里改过）
//! 2. `db::default_data_dir()`（与 Vada.exe 一致）
//!
//! 失败回退到 default；project_service 负责建子目录。

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::db;
use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::project::{Project, ProjectInput, ProjectReorderItem};
use crate::services::project_service::ProjectService;
use crate::services::settings_service::SettingsService;

/// project 子命令动作
#[derive(Subcommand, Debug)]
pub enum ProjectAction {
    /// 列出项目
    List(ListArgs),
    /// 获取项目详情
    Get {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 创建项目
    Create(CreateArgs),
    /// 更新项目
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
    },
    /// 删除项目
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
        /// 同时物理删除项目文件夹
        #[arg(long)]
        with_folder: bool,
    },
    /// 归档项目
    Archive {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 取消归档
    Unarchive {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// v2.25.0：批量重排项目（拖拽排序，CSV 格式 `id:order,id:order,...`）
    Reorder {
        /// 重排项，格式 `id:sort_order` 逗号分隔，如 `aaa:0,bbb:1,ccc:2`
        #[arg(long)]
        items: String,
    },
}

/// project list 参数
#[derive(Args, Debug, Default)]
pub struct ListArgs {
    /// 包含已归档项目
    #[arg(long)]
    pub include_archived: bool,
    /// 按 name / code / notes / client / project_type 模糊搜索
    #[arg(long)]
    pub search: Option<String>,
}

/// project create / update 参数
#[derive(Args, Debug, Clone)]
pub struct CreateArgs {
    /// 项目名称
    #[arg(long)]
    pub name: String,
    /// 项目编号
    #[arg(long)]
    pub code: Option<String>,
    /// 项目类型（green/sponge/energy/other）
    #[arg(long = "type", default_value = "other")]
    pub project_type: String,
    /// 项目阶段（pre_consult/scheme/construction/construction_support/closing）
    #[arg(long, default_value = "pre_consult")]
    pub phase: String,
    /// 客户名称
    #[arg(long)]
    pub client: Option<String>,
    /// 开始日期 YYYY-MM-DD
    #[arg(long)]
    pub start: Option<String>,
    /// 结束日期 YYYY-MM-DD
    #[arg(long)]
    pub end: Option<String>,
    /// 备注
    #[arg(long)]
    pub notes: Option<String>,
    /// 颜色（#RRGGBB）
    #[arg(long)]
    pub color: Option<String>,
    /// 项目缩略图绝对路径
    #[arg(long)]
    pub thumbnail: Option<String>,
}

/// project 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: ProjectAction,
) -> Result<()> {
    let svc = ProjectService::new(db.clone());

    match action {
        ProjectAction::List(args) => cmd_list(&svc, output, &args).await,
        ProjectAction::Get { id } => cmd_get(&svc, output, &id).await,
        ProjectAction::Create(args) => cmd_create(&db, &svc, output, args).await,
        ProjectAction::Update { id, args } => {
            cmd_update(&svc, output, &id, args).await
        }
        ProjectAction::Delete {
            id,
            yes,
            with_folder,
        } => cmd_delete(&svc, output, &id, yes, with_folder).await,
        ProjectAction::Archive { id } => cmd_archive(&svc, output, &id, true).await,
        ProjectAction::Unarchive { id } => cmd_archive(&svc, output, &id, false).await,
        ProjectAction::Reorder { items } => cmd_reorder(&svc, output, &items).await,
    }
}

/// project list
async fn cmd_list(
    svc: &ProjectService,
    output: &Output,
    args: &ListArgs,
) -> Result<()> {
    let items = svc
        .list(args.include_archived, args.search.as_deref())
        .await
        .map_err(CliError::from)?;
    print_projects(output, &items);
    Ok(())
}

/// project get
async fn cmd_get(svc: &ProjectService, output: &Output, id: &str) -> Result<()> {
    let p = svc.get(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&p);
    } else {
        print_project_object(output, &p);
    }
    Ok(())
}

/// project create
async fn cmd_create(
    db: &Arc<DatabaseConnection>,
    svc: &ProjectService,
    output: &Output,
    args: CreateArgs,
) -> Result<()> {
    let data_dir = resolve_data_dir(db).await;
    let input = create_args_to_input(&args);
    let p = svc.create(input, &data_dir).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&p);
    } else {
        output.success(&format!("已创建项目: {} ({})", p.name, p.id));
        print_project_object(output, &p);
    }
    Ok(())
}

/// project update
async fn cmd_update(
    svc: &ProjectService,
    output: &Output,
    id: &str,
    args: CreateArgs,
) -> Result<()> {
    let input = create_args_to_input(&args);
    let p = svc.update(id, input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&p);
    } else {
        output.success(&format!("已更新项目: {} ({})", p.name, p.id));
    }
    Ok(())
}

/// project delete
async fn cmd_delete(
    svc: &ProjectService,
    output: &Output,
    id: &str,
    yes: bool,
    with_folder: bool,
) -> Result<()> {
    if !yes {
        // 简单确认：依赖调用方传入 --yes；非交互场景（如脚本）可跳过
        output.warn("未传 --yes，自动跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id, with_folder)
        .await
        .map_err(CliError::from)?;
    output.success(&format!(
        "已删除项目 {id}{}",
        if with_folder { "（含文件夹）" } else { "" }
    ));
    Ok(())
}

/// project archive / unarchive
async fn cmd_archive(
    svc: &ProjectService,
    output: &Output,
    id: &str,
    archived: bool,
) -> Result<()> {
    let p = svc.archive(id, archived).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&p);
    } else {
        output.success(&format!(
            "已{}归档: {} ({})",
            if archived { "" } else { "取消" },
            p.name,
            p.id
        ));
    }
    Ok(())
}

/// v2.25.0：project reorder（拖拽同步）
///
/// `--items` 解析规则：
/// - CSV 格式：`id1:order1,id2:order2,...`
/// - 例：`vada project reorder --items "aaaa:0,bbbb:1,cccc:2"`
/// - 空段（如尾随逗号）会被忽略
/// - `id` 段缺失或 `order` 非整数 → 整批拒绝
async fn cmd_reorder(svc: &ProjectService, output: &Output, items: &str) -> Result<()> {
    let parsed = parse_reorder_items(items)?;
    if parsed.is_empty() {
        return Err(CliError::Arg("--items 不能为空（至少 1 个 id:order）".into()).into());
    }
    // v2.30.8 · P4：CSV 中的 ID 也必须是合法 UUID（非法 → invalid_argument / 退出码 3）
    for item in &parsed {
        if crate::cli::parse_uuid_arg(&item.id).is_err() {
            return Err(CliError::Arg(format!("--items 中 ID 非法（应为 UUID）: {}", item.id)).into());
        }
    }
    let n = parsed.len();
    svc.reorder(parsed).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&serde_json::json!({ "ok": true, "count": n }));
    } else {
        output.success(&format!("已重排 {n} 个项目"));
    }
    Ok(())
}

/// 解析 `--items` 字符串 → `Vec<ProjectReorderItem>`
///
/// 失败时返回 `CliError::Arg`，CLI 层会友好提示。
fn parse_reorder_items(items: &str) -> Result<Vec<ProjectReorderItem>> {
    let mut out = Vec::new();
    for seg in items.split(',') {
        let seg = seg.trim();
        if seg.is_empty() {
            continue;
        }
        let (id, order) = seg.split_once(':').ok_or_else(|| {
            CliError::Arg(format!("--items 段 '{seg}' 缺少 ':' 分隔符（期望 'id:order'）"))
        })?;
        let id = id.trim();
        if id.is_empty() {
            return Err(CliError::Arg(format!("--items 段 '{seg}' id 为空")).into());
        }
        let order: i32 = order.trim().parse().map_err(|e| {
            CliError::Arg(format!("--items 段 '{seg}' order 解析失败: {e}（期望整数）"))
        })?;
        out.push(ProjectReorderItem {
            id: id.to_string(),
            sort_order: order,
        });
    }
    Ok(out)
}

/// 把 CreateArgs → ProjectInput
fn create_args_to_input(args: &CreateArgs) -> ProjectInput {
    ProjectInput {
        name: args.name.clone(),
        code: args.code.clone(),
        project_type: args.project_type.clone(),
        phase: args.phase.clone(),
        client: args.client.clone(),
        start_date: args.start.clone(),
        end_date: args.end.clone(),
        notes: args.notes.clone(),
        color: args.color.clone(),
        thumbnail_path: args.thumbnail.clone(),
    }
}

/// 解析 data_dir（settings.data_dir 优先，否则用 db 父目录）
async fn resolve_data_dir(db: &Arc<DatabaseConnection>) -> std::path::PathBuf {
    let default = db::default_data_dir();
    let settings = SettingsService::new(db.clone(), default.clone());
    if let Ok(s) = settings.get().await {
        if let Some(d) = s.data_dir {
            return std::path::PathBuf::from(d);
        }
    }
    default
}

/// 打印项目列表（表格）
fn print_projects(output: &Output, items: &[Project]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|p| {
            vec![
                p.id.chars().take(8).collect::<String>() + "…",
                p.name.clone(),
                p.code.clone().unwrap_or_default(),
                p.project_type.clone(),
                p.phase.clone(),
                p.client.clone().unwrap_or_default(),
                p.status.clone(),
            ]
        })
        .collect();
    output.print_table(
        &["ID", "名称", "编号", "类型", "阶段", "客户", "状态"],
        &rows,
    );
}

/// 打印项目详情（人类可读 key-value）
fn print_project_object(_output: &Output, p: &Project) {
    use comfy_table::{Row, Table};
    let mut table = Table::new();
    table.set_header(vec!["字段", "值"]);
    table.add_row(Row::from(vec!["ID", p.id.as_str()]));
    table.add_row(Row::from(vec!["名称", p.name.as_str()]));
    table.add_row(Row::from(vec!["编号", p.code.as_deref().unwrap_or("—")]));
    table.add_row(Row::from(vec!["类型", p.project_type.as_str()]));
    table.add_row(Row::from(vec!["阶段", p.phase.as_str()]));
    table.add_row(Row::from(vec!["客户", p.client.as_deref().unwrap_or("—")]));
    table.add_row(Row::from(vec![
        "开始",
        p.start_date.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "结束",
        p.end_date.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec!["状态", p.status.as_str()]));
    table.add_row(Row::from(vec![
        "颜色",
        p.color.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "备注",
        p.notes.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec!["文件夹", p.folder_path.as_str()]));
    println!("{table}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, task};
    use sea_orm::{ConnectionTrait, DbBackend, Schema};
    use tempfile::tempdir;

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmt = schema.create_table_from_entity(project::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        // v2.15.0 T-3063：list 会查询 tasks 表统计未完成任务数，测试库必须建表
        let stmt = schema.create_table_from_entity(task::Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        Arc::new(db)
    }

    fn sample(name: &str) -> CreateArgs {
        CreateArgs {
            name: name.to_string(),
            code: None,
            project_type: "other".to_string(),
            phase: "pre_consult".to_string(),
            client: None,
            start: None,
            end: None,
            notes: None,
            color: None,
            thumbnail: None,
        }
    }

    #[tokio::test]
    async fn create_via_service_round_trip() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let dir = tempdir().unwrap();
        let p = svc
            .create(create_args_to_input(&sample("X")), dir.path())
            .await
            .unwrap();
        assert_eq!(p.name, "X");
        assert_eq!(p.status, "active");
    }

    #[tokio::test]
    async fn list_after_create_returns_it() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let dir = tempdir().unwrap();
        svc.create(create_args_to_input(&sample("A")), dir.path())
            .await
            .unwrap();
        let list = svc.list(false, None).await.unwrap();
        assert_eq!(list.len(), 1);
    }

    #[tokio::test]
    async fn archive_then_unarchive() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let dir = tempdir().unwrap();
        let p = svc
            .create(create_args_to_input(&sample("A")), dir.path())
            .await
            .unwrap();
        svc.archive(&p.id, true).await.unwrap();
        assert_eq!(svc.list(false, None).await.unwrap().len(), 0);
        svc.archive(&p.id, false).await.unwrap();
        assert_eq!(svc.list(false, None).await.unwrap().len(), 1);
    }

    // =================================================================
    // v2.25.0：parse_reorder_items 单测
    // =================================================================

    #[test]
    fn parse_reorder_items_basic() {
        let items = parse_reorder_items("aaa:0,bbb:1,ccc:2").unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].id, "aaa");
        assert_eq!(items[0].sort_order, 0);
        assert_eq!(items[2].id, "ccc");
        assert_eq!(items[2].sort_order, 2);
    }

    #[test]
    fn parse_reorder_items_trims_whitespace() {
        let items = parse_reorder_items(" aaa : 0 , bbb : 1 ").unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].id, "aaa");
        assert_eq!(items[1].sort_order, 1);
    }

    #[test]
    fn parse_reorder_items_skips_empty_segments() {
        // 尾随逗号 / 中间空格段都应忽略
        let items = parse_reorder_items("aaa:0,,bbb:1,").unwrap();
        assert_eq!(items.len(), 2);
    }

    #[test]
    fn parse_reorder_items_rejects_missing_colon() {
        let r = parse_reorder_items("aaa,bbb:1");
        assert!(r.is_err());
    }

    #[test]
    fn parse_reorder_items_rejects_non_integer_order() {
        let r = parse_reorder_items("aaa:abc");
        assert!(r.is_err());
    }

    #[test]
    fn parse_reorder_items_rejects_empty_id() {
        let r = parse_reorder_items(":0");
        assert!(r.is_err());
    }

    #[test]
    fn parse_reorder_items_empty_string_returns_empty_vec() {
        let items = parse_reorder_items("").unwrap();
        assert!(items.is_empty());
    }

    /// v2.25.0：CLI 端到端 reorder 验证（service 层）
    #[tokio::test]
    async fn cli_reorder_via_service() {
        let db = build_test_db().await;
        let svc = ProjectService::new(db);
        let dir = tempdir().unwrap();
        let a = svc
            .create(create_args_to_input(&sample("A")), dir.path())
            .await
            .unwrap();
        let b = svc
            .create(create_args_to_input(&sample("B")), dir.path())
            .await
            .unwrap();
        let c = svc
            .create(create_args_to_input(&sample("C")), dir.path())
            .await
            .unwrap();
        // 反转顺序：C=0, B=1, A=2
        let items = parse_reorder_items(&format!(
            "{}:0,{}:1,{}:2",
            c.id, b.id, a.id
        ))
        .unwrap();
        svc.reorder(items).await.unwrap();
        let list = svc.list(false, None).await.unwrap();
        assert_eq!(list[0].id, c.id, "新顺序 C→B→A");
        assert_eq!(list[1].id, b.id);
        assert_eq!(list[2].id, a.id);
    }
}
