//! v2.10.0：task 子命令（T-2024 真实逻辑）
//!
//! ## 命令
//! - `vada task list [--project <id>] [--status <s>] [--priority <0-3>] [--tag <id>] [--inbox] [--search <text>] [--trash]`
//! - `vada task get <id>`
//! - `vada task create --title <t> [--project <id>] [--priority <0-3>] [--started-at <iso>] [--due <iso>] [--description <d>] [--tag <id,id,...>] [--inbox] [--estimate <min>]`
//! - `vada task update <id> [--title] [--project] [--priority] [--started-at] [--due] [--description] [--estimate] [--tag]`
//! - `vada task complete <id>`
//! - `vada task reopen <id>`
//! - `vada task delete <id> [--yes]` — v2.18.0：软删除（进垃圾桶，可用 restore 恢复）
//! - `vada task purge <id> [--yes]` — v2.18.0：永久删除（不可逆）
//! - `vada task restore <id>` — v2.18.0：恢复软删除任务
//! - `vada task empty-trash [--yes]` — v2.18.0：清空垃圾桶
//! - `vada task set-status <id> <status>`
//! - `vada task move <id> --project <new_id>` / `vada task move <id> --inbox`（移除项目）
//!
//! ## v2.16.0 T-3061-fix 准点提醒联动（联动字段变更）
//! - `task create --started-at <iso>` 时，服务端**自动**以 `<iso>` 作为 `remind_at` 创建准点提醒
//!   - 例：`vada task create --title "明天 8 点去跑步" --started-at 2026-07-25T08:00:00+08:00`
//!     → 创建任务 + 自动在 2026-07-25 08:00 提醒
//! - 任务已有提醒时**不覆盖**（用户显式管理优先）
//! - `task update --started-at` 同样支持（仅"首次设置"时自动建，已有的不动）
//!
//! ## v2.16.0 时间字段语义（关键变更）
//! - **`started_at`**：任务的**开始时间**。用户说「明天早上 8 点」应填这里
//! - **`due_date`**：任务的**截止时间**。用户**未说明时不要瞎猜**，传 null 即可
//! - v2.15.0 之前准点提醒联动 `due_date`；v2.16.0 改为联动 `started_at`（用户语义：「明确时间」= 开始时间）
//!
//! ## v2.18.0 软删除（垃圾桶）
//! - `task delete <id>` 改为软删除（任务进入垃圾桶，可恢复）
//! - `task purge <id>` 才是永久删除（不可逆）
//! - `task restore <id>` 恢复软删除任务
//! - `task empty-trash` 一次性清空垃圾桶
//! - `task list --trash` 查看垃圾桶中的任务

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate, TaskViewCounts};
use crate::services::task_service::TaskService;

/// task 子命令动作
#[derive(Subcommand, Debug)]
pub enum TaskAction {
    /// 列出任务
    List(ListArgs),
    /// 获取任务详情
    Get {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 创建任务
    Create(CreateArgs),
    /// 更新任务
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
    },
    /// 标记任务为已完成
    Complete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 重新打开已完成任务
    Reopen {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 删除任务（v2.18.0：软删除，进入垃圾桶，可用 restore 恢复）
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
    /// v2.18.0：永久删除任务（不可逆，从数据库物理删除）
    Purge {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
    /// v2.18.0：恢复软删除任务（从垃圾桶还原到正常视图）
    Restore {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// v2.18.0：清空垃圾桶（永久删除所有软删除任务）
    EmptyTrash {
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
    /// 设置任务状态（短词：doing/short_term/long_term/done/cancelled）
    SetStatus {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        status: String,
    },
    /// 跨项目移动任务（指定 --project 或 --inbox 移到收件箱）
    Move {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[arg(long, conflicts_with = "inbox", value_parser = crate::cli::parse_uuid_arg)]
        project: Option<String>,
        /// 移到收件箱
        #[arg(long, conflicts_with = "project")]
        inbox: bool,
    },
    /// v2.16.0 T-3064：侧边栏 5 视图任务数量（all/today/week/inbox/doing/completed/trashed）
    Counts,
}

/// task list 参数
#[derive(Args, Debug, Default)]
pub struct ListArgs {
    /// 按项目过滤
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub project: Option<String>,
    /// 按状态过滤（short_term/doing/long_term/done/cancelled）
    #[arg(long)]
    pub status: Option<String>,
    /// 按优先级过滤（0=P0 紧急 / 1=P1 高 / 2=P2 中 / 3=P3 低）
    #[arg(long, value_parser = clap::value_parser!(i32).range(0..=3))]
    pub priority: Option<i32>,
    /// 按标签过滤
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub tag: Option<String>,
    /// 仅收件箱任务
    #[arg(long)]
    pub inbox: bool,
    /// 按 title / description 模糊搜索
    #[arg(long)]
    pub search: Option<String>,
    /// 仅到期早于该日期的任务（ISO 格式）
    #[arg(long)]
    pub due_before: Option<String>,
    /// 仅到期晚于该日期的任务（ISO 格式）
    #[arg(long)]
    pub due_after: Option<String>,
    /// v2.18.0：仅查看垃圾桶中的任务（软删除）
    #[arg(long)]
    pub trash: bool,
}

/// task create / update 参数
#[derive(Args, Debug, Clone, Default)]
pub struct CreateArgs {
    /// 任务标题
    #[arg(long)]
    pub title: Option<String>,
    /// 所属项目 ID
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub project: Option<String>,
    /// 任务描述
    #[arg(long)]
    pub description: Option<String>,
    /// 优先级（0=P0 紧急 / 1=P1 高 / 2=P2 中 / 3=P3 低）
    #[arg(long, value_parser = clap::value_parser!(i32).range(0..=3))]
    pub priority: Option<i32>,
    /// 截止时间（ISO-8601）
    #[arg(long)]
    pub due: Option<String>,
    /// 开始时间（ISO-8601）
    #[arg(long)]
    pub started_at: Option<String>,
    /// 预计耗时（分钟）
    #[arg(long)]
    pub estimate: Option<i32>,
    /// 标签 ID 列表（逗号分隔）
    #[arg(long, value_delimiter = ',', value_parser = crate::cli::parse_uuid_arg)]
    pub tag: Vec<String>,
    /// 加入收件箱
    #[arg(long)]
    pub inbox: bool,
}

/// task 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: TaskAction,
) -> Result<()> {
    let svc = TaskService::new(db.clone());

    match action {
        TaskAction::List(args) => cmd_list(&svc, output, args).await,
        TaskAction::Get { id } => cmd_get(&svc, output, &id).await,
        TaskAction::Create(args) => cmd_create(&svc, output, args).await,
        TaskAction::Update { id, args } => cmd_update(&svc, output, &id, args).await,
        TaskAction::Complete { id } => cmd_complete(&svc, output, &id, true).await,
        TaskAction::Reopen { id } => cmd_complete(&svc, output, &id, false).await,
        TaskAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
        TaskAction::Purge { id, yes } => cmd_purge(&svc, output, &id, yes).await,
        TaskAction::Restore { id } => cmd_restore(&svc, output, &id).await,
        TaskAction::EmptyTrash { yes } => cmd_empty_trash(&svc, output, yes).await,
        TaskAction::SetStatus { id, status } => {
            cmd_set_status(&svc, output, &id, &status).await
        }
        TaskAction::Move { id, project, inbox } => {
            cmd_move(&svc, output, &id, project, inbox).await
        }
        TaskAction::Counts => cmd_counts(&svc, output).await,
    }
}

/// task list
async fn cmd_list(svc: &TaskService, output: &Output, args: ListArgs) -> Result<()> {
    let filter = TaskFilter {
        project_id: args.project,
        status: args.status,
        status_in: None,
        priority: args.priority,
        inbox: if args.inbox { Some(true) } else { None },
        tag_id: args.tag,
        // v2.19.0：CLI 不支持多标签筛选（原则 12：CLI 调用方是人/脚本，无层级展开需求）
        tag_ids: None,
        search: args.search,
        due_before: args.due_before,
        due_after: args.due_after,
        // v2.18.0：--trash 仅查看垃圾桶任务
        deleted: if args.trash { Some(true) } else { None },
    };
    let items = svc.list(filter).await.map_err(CliError::from)?;
    print_tasks(output, &items);
    Ok(())
}

/// task get
async fn cmd_get(svc: &TaskService, output: &Output, id: &str) -> Result<()> {
    let t = svc.get(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        print_task_object(&t);
    }
    Ok(())
}

/// task create
async fn cmd_create(svc: &TaskService, output: &Output, args: CreateArgs) -> Result<()> {
    // v2.30.8 · P3：必填缺失只输出一条结构化错误，不再先打 warn 行
    // （旧实现会先写 `{"level":"warn"...}`，破坏 `--json` 下 stderr 单条 JSON 的契约）
    let title = match args.title {
        Some(t) if !t.trim().is_empty() => t,
        _ => return Err(CliError::Arg("--title 必填".into()).into()),
    };
    let input = TaskInput {
        title,
        project_id: args.project,
        description: args.description,
        priority: args.priority.unwrap_or(2),
        due_date: args.due,
        started_at: args.started_at,
        estimated_minutes: args.estimate,
        is_favorite: false,
        inbox: args.inbox,
        tag_ids: args.tag,
    };
    let t = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已创建任务: {} ({})", t.title, t.id));
        print_task_object(&t);
    }
    Ok(())
}

/// task update
async fn cmd_update(
    svc: &TaskService,
    output: &Output,
    id: &str,
    args: CreateArgs,
) -> Result<()> {
    let upd = TaskUpdate {
        title: args.title,
        project_id: args.project,
        description: args.description,
        priority: args.priority,
        status: None,
        due_date: args.due,
        started_at: args.started_at,
        estimated_minutes: args.estimate,
        is_favorite: None,
        inbox: if args.inbox { Some(true) } else { None },
        tag_ids: if args.tag.is_empty() { None } else { Some(args.tag) },
        sort_order: None,
        // v2.30.7：CLI 暂无进度参数（不随更新覆盖任务进度）
        progress: None,
        // v2.35.0：CLI 不提供清空标志（显式传空值的既有语义保持不变）
        clear_description: None,
        clear_due_date: None,
        clear_project_id: None,
    };
    let t = svc.update(id, upd).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已更新任务: {} ({})", t.title, t.id));
    }
    Ok(())
}

/// task complete / reopen
async fn cmd_complete(
    svc: &TaskService,
    output: &Output,
    id: &str,
    completed: bool,
) -> Result<()> {
    let t = svc.complete(id, completed).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!(
            "已{}任务: {} ({})",
            if completed { "完成" } else { "重开" },
            t.title,
            t.id
        ));
    }
    Ok(())
}

/// task delete（v2.18.0：软删除，进入垃圾桶）
async fn cmd_delete(
    svc: &TaskService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!(
        "已软删除任务 {id}（已进入垃圾桶，可用 `vada task restore {id}` 恢复，或 `vada task purge {id}` 永久删除）"
    ));
    Ok(())
}

/// v2.18.0：task purge（永久删除，不可逆）
async fn cmd_purge(
    svc: &TaskService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过永久删除（保护机制）。如确认请加 --yes（此操作不可逆）");
        return Ok(());
    }
    svc.purge(id).await.map_err(CliError::from)?;
    output.success(&format!("已永久删除任务 {id}（不可恢复）"));
    Ok(())
}

/// v2.18.0：task restore（恢复软删除任务）
async fn cmd_restore(svc: &TaskService, output: &Output, id: &str) -> Result<()> {
    let t = svc.restore(id).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已恢复任务: {} ({})", t.title, t.id));
    }
    Ok(())
}

/// v2.18.0：task empty-trash（清空垃圾桶）
async fn cmd_empty_trash(svc: &TaskService, output: &Output, yes: bool) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过清空垃圾桶（保护机制）。如确认请加 --yes（此操作不可逆）");
        return Ok(());
    }
    let n = svc.purge_all().await.map_err(CliError::from)?;
    output.success(&format!("已清空垃圾桶，永久删除 {n} 个任务"));
    Ok(())
}

/// task set-status
async fn cmd_set_status(
    svc: &TaskService,
    output: &Output,
    id: &str,
    status: &str,
) -> Result<()> {
    let t = svc.set_status(id, status).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        output.success(&format!("已设置状态: {} → {} ({})", t.title, t.status, t.id));
    }
    Ok(())
}

/// task move
async fn cmd_move(
    svc: &TaskService,
    output: &Output,
    id: &str,
    project: Option<String>,
    inbox: bool,
) -> Result<()> {
    let target = if inbox { None } else { project };
    let t = svc
        .move_to_project(id, target.clone())
        .await
        .map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&t);
    } else {
        let target_str = target.as_deref().unwrap_or("收件箱");
        output.success(&format!(
            "已移动任务 {} → {} ({})",
            t.title, target_str, t.id
        ));
    }
    Ok(())
}

/// v2.16.0 T-3064：5 视图任务数量
async fn cmd_counts(svc: &TaskService, output: &Output) -> Result<()> {
    let c = svc.count_by_view().await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&c);
    } else {
        print_counts_table(output, &c);
    }
    Ok(())
}

/// 打印 7 视图数量（人类可读 key-value）
#[allow(dead_code, unused_variables)] // output 仅为了与其它 print_*_table 函数签名对齐（保持一致扩展性）
fn print_counts_table(output: &Output, c: &TaskViewCounts) {
    use comfy_table::{Row, Table};
    let mut table = Table::new();
    table.set_header(vec!["视图", "数量"]);
    table.add_row(Row::from(vec!["全部任务", c.all.to_string().as_str()]));
    table.add_row(Row::from(vec!["今天", c.today.to_string().as_str()]));
    table.add_row(Row::from(vec!["本周", c.week.to_string().as_str()]));
    table.add_row(Row::from(vec!["收件箱", c.inbox.to_string().as_str()]));
    table.add_row(Row::from(vec!["进行中", c.doing.to_string().as_str()]));
    // v2.18.0：新增 completed / trashed
    table.add_row(Row::from(vec!["已完成", c.completed.to_string().as_str()]));
    table.add_row(Row::from(vec!["垃圾桶", c.trashed.to_string().as_str()]));
    println!("{table}");
}

/// 打印任务列表（表格）
fn print_tasks(output: &Output, items: &[Task]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|t| {
            vec![
                t.id.chars().take(8).collect::<String>() + "…",
                t.title.clone(),
                priority_label(t.priority).to_string(),
                t.status.clone(),
                t.due_date.clone().unwrap_or_else(|| "—".into()),
                if t.inbox { "✓".into() } else { "—".into() },
                t.project_id
                    .as_ref()
                    .map(|s| s.chars().take(8).collect::<String>() + "…")
                    .unwrap_or_else(|| "—".into()),
            ]
        })
        .collect();
    output.print_table(
        &["ID", "标题", "优先级", "状态", "截止", "收件箱", "项目"],
        &rows,
    );
}

/// 任务详情（人类可读 key-value）
fn print_task_object(t: &Task) {
    use comfy_table::{Row, Table};
    let mut table = Table::new();
    table.set_header(vec!["字段", "值"]);
    table.add_row(Row::from(vec!["ID", t.id.as_str()]));
    table.add_row(Row::from(vec!["标题", t.title.as_str()]));
    table.add_row(Row::from(vec![
        "描述",
        t.description.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "项目",
        t.project_id.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "优先级",
        priority_label(t.priority),
    ]));
    table.add_row(Row::from(vec!["状态", t.status.as_str()]));
    table.add_row(Row::from(vec![
        "截止",
        t.due_date.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "开始",
        t.started_at.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "完成",
        t.completed_at.as_deref().unwrap_or("—"),
    ]));
    table.add_row(Row::from(vec![
        "预估",
        t.estimated_minutes
            .map(|m| format!("{m} 分钟"))
            .unwrap_or_else(|| "—".into())
            .as_str(),
    ]));
    table.add_row(Row::from(vec![
        "收藏",
        if t.is_favorite { "✓" } else { "—" },
    ]));
    table.add_row(Row::from(vec![
        "收件箱",
        if t.inbox { "✓" } else { "—" },
    ]));
    table.add_row(Row::from(vec![
        "标签",
        if t.tag_ids.is_empty() {
            "—".to_string()
        } else {
            t.tag_ids.join(", ")
        }
        .as_str(),
    ]));
    table.add_row(Row::from(vec!["创建", t.created_at.as_str()]));
    table.add_row(Row::from(vec!["更新", t.updated_at.as_str()]));
    // v2.18.0：软删除标记
    table.add_row(Row::from(vec![
        "已删除",
        t.deleted_at.as_deref().unwrap_or("—"),
    ]));
    println!("{table}");
}

fn priority_label(p: i32) -> &'static str {
    match p {
        0 => "P0 紧急",
        1 => "P1 高",
        2 => "P2 中",
        3 => "P3 低",
        _ => "未知",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, task, task_status, task_tag};
    use sea_orm::{ActiveModelTrait, ConnectionTrait, DbBackend, Schema, Set};
    use crate::utils::id::{new_uuid, now_iso};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmts = [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(task::Entity),
            schema.create_table_from_entity(task_status::Entity),
            schema.create_table_from_entity(task_tag::Entity),
        ];
        for stmt in stmts {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        // 预填 5 个状态
        let now = now_iso();
        for (id, value, label, color, kind, so) in [
            ("ts_d1", "doing", "进行中", "#2563EB", "active", 0),
            ("ts_d2", "short_term", "短期", "#64748B", "active", 1),
            ("ts_d3", "long_term", "长期", "#7C3AED", "active", 2),
            ("ts_d4", "done", "已完成", "#059669", "completed", 3),
            ("ts_d5", "cancelled", "已取消", "#DC2626", "cancelled", 4),
        ] {
            let _ = task_status::ActiveModel {
                id: Set(id.to_string()),
                value: Set(value.to_string()),
                label: Set(label.to_string()),
                icon: Set(None),
                color: Set(color.to_string()),
                kind: Set(kind.to_string()),
                sort_order: Set(so),
                is_system: Set(1),
                created_at: Set(now.clone()),
            }
            .insert(&db)
            .await;
        }
        Arc::new(db)
    }

    #[tokio::test]
    async fn create_and_complete_via_service() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc
            .create(TaskInput {
                title: "Hello".to_string(),
                project_id: None,
                description: None,
                priority: 1,
                due_date: None,
                started_at: None,
                estimated_minutes: None,
                is_favorite: false,
                inbox: true,
                tag_ids: vec![],
            })
            .await
            .unwrap();
        let done = svc.complete(&t.id, true).await.unwrap();
        assert_eq!(done.status, "done");
        let _ = new_uuid; // suppress unused import
    }
}
