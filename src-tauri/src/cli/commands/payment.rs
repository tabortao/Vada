//! v2.10.0：payment 子命令（T-2029 真实逻辑）
//!
//! ## 命令
//! - `vada payment list [--project <id>] [--status pending|received|overdue]`
//! - `vada payment get <id>`
//! - `vada payment create --project <id> --name <n> --amount <float> [--expected YYYY-MM-DD] [--notes]`
//! - `vada payment update <id> [--name] [--amount] [--expected] [--actual] [--actual-amount] [--notes]`
//! - `vada payment delete <id> [--yes]`
//! - `vada payment receive <id> --amount <float> --date YYYY-MM-DD`（标记已收款）
//! - `vada payment summary --project <id>`（项目收款汇总）
//! - `vada payment overdue [--limit <n>]`（跨项目逾期提醒）

use std::sync::Arc;

use anyhow::Result;
use clap::{Args, Subcommand};
use sea_orm::DatabaseConnection;

use crate::cli::error::CliError;
use crate::cli::output::Output;
use crate::db::models::payment_node::{
    PaymentFilter, PaymentNode, PaymentNodeInput, PaymentReceiveInput, PaymentSummary,
};
use crate::services::payment_service::PaymentService;

/// payment 子命令动作
#[derive(Subcommand, Debug)]
pub enum PaymentAction {
    /// 列出收款节点
    List {
        /// 按项目过滤
        #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
        project: Option<String>,
        /// 按状态过滤（pending/received/overdue）
        #[arg(long)]
        status: Option<String>,
    },
    /// 获取收款节点详情
    Get {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
    },
    /// 创建收款节点
    Create(CreateArgs),
    /// 更新收款节点
    Update {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        #[command(flatten)]
        args: CreateArgs,
    },
    /// 删除收款节点
    Delete {
        #[arg(value_parser = crate::cli::parse_uuid_arg)]
        id: String,
        /// 跳过确认提示
        #[arg(long)]
        yes: bool,
    },
    /// 标记收款节点已收款
    Receive(ReceiveArgs),
    /// 项目收款汇总
    Summary {
        /// 所属项目 ID
        #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
        project: String,
    },
    /// 跨项目逾期提醒
    Overdue {
        /// 最多返回条数
        #[arg(long, default_value = "20")]
        limit: i32,
    },
}

/// payment create / update 参数
#[derive(Args, Debug, Clone, Default)]
pub struct CreateArgs {
    /// 所属项目 ID
    #[arg(long, value_parser = crate::cli::parse_uuid_arg)]
    pub project: Option<String>,
    /// 节点名称
    #[arg(long = "name")]
    pub node_name: Option<String>,
    /// 应收金额
    #[arg(long)]
    pub amount: Option<f64>,
    /// 应收日期（YYYY-MM-DD）
    #[arg(long)]
    pub expected: Option<String>,
    /// 实收日期（YYYY-MM-DD）
    #[arg(long)]
    pub actual: Option<String>,
    /// 实收金额
    #[arg(long)]
    pub actual_amount: Option<f64>,
    /// 备注
    #[arg(long)]
    pub notes: Option<String>,
}

/// payment receive 参数
#[derive(Args, Debug, Clone)]
pub struct ReceiveArgs {
    /// 节点 ID
    #[arg(value_parser = crate::cli::parse_uuid_arg)]
    pub id: String,
    /// 实收金额
    #[arg(long)]
    pub amount: f64,
    /// 实收日期 YYYY-MM-DD
    #[arg(long)]
    pub date: String,
}

/// payment 子命令执行入口
pub async fn execute(
    db: Arc<DatabaseConnection>,
    output: &Output,
    action: PaymentAction,
) -> Result<()> {
    let svc = PaymentService::new(db.clone());

    match action {
        PaymentAction::List { project, status } => cmd_list(&svc, output, project, status).await,
        PaymentAction::Get { id } => cmd_get(&svc, output, &id).await,
        PaymentAction::Create(args) => cmd_create(&svc, output, args).await,
        PaymentAction::Update { id, args } => cmd_update(&svc, output, &id, args).await,
        PaymentAction::Delete { id, yes } => cmd_delete(&svc, output, &id, yes).await,
        PaymentAction::Receive(args) => cmd_receive(&svc, output, args).await,
        PaymentAction::Summary { project } => cmd_summary(&svc, output, &project).await,
        PaymentAction::Overdue { limit } => cmd_overdue(&svc, output, limit).await,
    }
}

async fn cmd_list(
    svc: &PaymentService,
    output: &Output,
    project: Option<String>,
    status: Option<String>,
) -> Result<()> {
    let filter = PaymentFilter {
        project_id: project,
        status,
    };
    let items = svc.list(filter).await.map_err(CliError::from)?;
    print_payments(output, &items);
    Ok(())
}

async fn cmd_get(
    svc: &PaymentService,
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
        t.add_row(Row::from(vec!["节点", n.node_name.as_str()]));
        t.add_row(Row::from(vec!["应收", format!("¥{:.2}", n.amount).as_str()]));
        t.add_row(Row::from(vec![
            "应收日期",
            n.expected_date.as_deref().unwrap_or("—"),
        ]));
        t.add_row(Row::from(vec![
            "实收日期",
            n.actual_date.as_deref().unwrap_or("—"),
        ]));
        t.add_row(Row::from(vec![
            "实收金额",
            n.actual_amount
                .map(|a| format!("¥{a:.2}"))
                .unwrap_or_else(|| "—".into())
                .as_str(),
        ]));
        t.add_row(Row::from(vec!["状态", n.status.as_str()]));
        t.add_row(Row::from(vec![
            "备注",
            n.notes.as_deref().unwrap_or("—"),
        ]));
        t.add_row(Row::from(vec!["创建", n.created_at.as_str()]));
        println!("{t}");
    }
    Ok(())
}

async fn cmd_create(
    svc: &PaymentService,
    output: &Output,
    args: CreateArgs,
) -> Result<()> {
    let project_id = args
        .project
        .ok_or_else(|| CliError::Arg("--project 必填".into()))?;
    let node_name = args
        .node_name
        .ok_or_else(|| CliError::Arg("--name 必填".into()))?;
    let amount = args
        .amount
        .ok_or_else(|| CliError::Arg("--amount 必填".into()))?;
    let input = PaymentNodeInput {
        project_id,
        node_name,
        amount,
        expected_date: args.expected,
        actual_date: args.actual,
        actual_amount: args.actual_amount,
        notes: args.notes,
    };
    let n = svc.create(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        output.success(&format!("已创建收款节点: {} ({})", n.node_name, n.id));
    }
    Ok(())
}

async fn cmd_update(
    svc: &PaymentService,
    output: &Output,
    id: &str,
    args: CreateArgs,
) -> Result<()> {
    // 更新需要保留 project_id，先 get
    let current = svc.get(id).await.map_err(CliError::from)?;
    let project_id = args.project.unwrap_or_else(|| current.project_id.clone());
    let node_name = args.node_name.unwrap_or_else(|| current.node_name.clone());
    let amount = args.amount.unwrap_or(current.amount);
    let input = PaymentNodeInput {
        project_id,
        node_name,
        amount,
        expected_date: args.expected.or(current.expected_date.clone()),
        actual_date: args.actual.or(current.actual_date.clone()),
        actual_amount: args.actual_amount.or(current.actual_amount),
        notes: args.notes.or(current.notes.clone()),
    };
    let n = svc.update(id, input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        output.success(&format!("已更新收款节点: {} ({})", n.node_name, n.id));
    }
    Ok(())
}

async fn cmd_delete(
    svc: &PaymentService,
    output: &Output,
    id: &str,
    yes: bool,
) -> Result<()> {
    if !yes {
        output.warn("未传 --yes，跳过删除（保护机制）。如确认删除请加 --yes");
        return Ok(());
    }
    svc.delete(id).await.map_err(CliError::from)?;
    output.success(&format!("已删除收款节点 {id}"));
    Ok(())
}

async fn cmd_receive(
    svc: &PaymentService,
    output: &Output,
    args: ReceiveArgs,
) -> Result<()> {
    let input = PaymentReceiveInput {
        id: args.id.clone(),
        actual_amount: args.amount,
        actual_date: args.date,
    };
    let n = svc.mark_received(input).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&n);
    } else {
        output.success(&format!(
            "已标记收款: {} ¥{:.2} ({})",
            n.node_name, args.amount, n.id
        ));
    }
    Ok(())
}

async fn cmd_summary(
    svc: &PaymentService,
    output: &Output,
    project: &str,
) -> Result<()> {
    let s = svc.summary(project).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&s);
    } else {
        print_summary(output, &s);
    }
    Ok(())
}

async fn cmd_overdue(
    svc: &PaymentService,
    output: &Output,
    limit: i32,
) -> Result<()> {
    let r = svc.overdue(limit).await.map_err(CliError::from)?;
    if output.is_json() {
        output.print_json(&r);
    } else {
        output.info(&format!(
            "逾期节点: {} 个，逾期金额: ¥{:.2}",
            r.overdue_count, r.overdue_amount
        ));
        print_payments(output, &r.nodes);
    }
    Ok(())
}

fn print_payments(output: &Output, items: &[PaymentNode]) {
    let rows: Vec<Vec<String>> = items
        .iter()
        .map(|n| {
            vec![
                n.id.chars().take(8).collect::<String>() + "…",
                n.project_id.chars().take(8).collect::<String>() + "…",
                n.node_name.clone(),
                format!("¥{:.2}", n.amount),
                n.expected_date.clone().unwrap_or_else(|| "—".into()),
                n.actual_date.clone().unwrap_or_else(|| "—".into()),
                n.actual_amount
                    .map(|a| format!("¥{a:.2}"))
                    .unwrap_or_else(|| "—".into()),
                n.status.clone(),
            ]
        })
        .collect();
    output.print_table(
        &[
            "ID",
            "项目",
            "节点",
            "应收",
            "应收日",
            "实收日",
            "实收额",
            "状态",
        ],
        &rows,
    );
}

fn print_summary(_output: &Output, s: &PaymentSummary) {
    use comfy_table::{Row, Table};
    let mut t = Table::new();
    t.set_header(vec!["指标", "值"]);
    t.add_row(Row::from(vec![
        "应收合计",
        format!("¥{:.2}", s.total_amount).as_str(),
    ]));
    t.add_row(Row::from(vec![
        "实收合计",
        format!("¥{:.2}", s.received_amount).as_str(),
    ]));
    t.add_row(Row::from(vec![
        "剩余应收",
        format!("¥{:.2}", s.remaining_amount).as_str(),
    ]));
    t.add_row(Row::from(vec![
        "收款率",
        format!("{:.1}%", s.received_rate).as_str(),
    ]));
    t.add_row(Row::from(vec!["节点总数", s.node_count.to_string().as_str()]));
    t.add_row(Row::from(vec!["已收节点", s.received_count.to_string().as_str()]));
    t.add_row(Row::from(vec!["逾期节点", s.overdue_count.to_string().as_str()]));
    println!("{t}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{payment_node, project};
    use sea_orm::{ActiveModelTrait, ConnectionTrait, DbBackend, Schema, Set};
    use crate::utils::id::{new_uuid, now_iso};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(payment_node::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_project(db: &DatabaseConnection) -> String {
        let id = new_uuid();
        let now = now_iso();
        let folder = std::env::temp_dir().join(format!("vada-cli-pay-test-{}", &id));
        std::fs::create_dir_all(&folder).unwrap();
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
            folder_path: Set(folder.to_string_lossy().to_string()),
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
    async fn create_and_list_via_service() {
        let db = build_test_db().await;
        let pid = seed_project(&db).await;
        let svc = PaymentService::new(db);
        let n = svc
            .create(PaymentNodeInput {
                project_id: pid.clone(),
                node_name: "首付款".to_string(),
                amount: 5000.0,
                expected_date: Some("2026-12-01".to_string()),
                actual_date: None,
                actual_amount: None,
                notes: None,
            })
            .await
            .unwrap();
        assert_eq!(n.node_name, "首付款");
        let list = svc
            .list(PaymentFilter {
                project_id: Some(pid),
                status: None,
            })
            .await
            .unwrap();
        assert_eq!(list.len(), 1);
    }
}
