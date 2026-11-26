//! v2.10.0：Vada CLI 模块（Tauri Sidecar · 独立运行）
//!
//! ## 架构（重构后）
//! - 不依赖 Vada.exe 启动
//! - CLI 自己初始化 sea-orm 连接 + 调 service 层
//! - 与 Vada.exe 通过 SQLite WAL 模式并发共享数据库
//!
//! ## 模块
//! - [Command]           clap 派生的子命令枚举（8 资源：health / project / task / tag / sub_task / note / review / payment）
//! - [run]               调度入口（async）：根据 `Command` 分发到对应子命令模块
//! - [db]                sea-orm 连接初始化 + DB 路径解析
//! - [error]             CliError + 退出码
//! - [commands]          各资源的 clap 参数定义 + 执行逻辑
//!
//! ## 命名约定
//! - Cargo bin 名 = `vada-cli`（避免与主 bin `vada` 冲突）
//! - Tauri sidecar 文件名 = `vada-<target-triple>[.exe]`
//! - 用户调用名 = `vada`（安装后）
//!
//! 调用方：`src/bin/vada.rs`（`#[tokio::main] fn main` 入口）。

use std::path::Path;
use std::sync::Arc;

use anyhow::Result;
use clap::Subcommand;
use sea_orm::DatabaseConnection;

pub mod commands;
pub mod db;
pub mod error;
pub mod output;

pub use error::{CliError, CliResult};
pub use output::Output;

/// clap 值解析器：校验资源 ID 必须是合法 UUID（v2.30.8 · P4）
///
/// ## 契约
/// - 合法 UUID：原样返回（不做大小写 / 连字符规范化）
/// - 非法格式：返回 Err → clap `ErrorKind::ValueValidation`
///   → `bin/vada.rs` 统一渲染为 `invalid_argument` + 退出码 3
///
/// ## 为什么在 clap 层做
/// 所有子命令共享同一校验点，避免每个 `cmd_*` 重复写前置检查；
/// 同时保证「非法 UUID」不会落到 service 层被误判为 `not_found`。
pub fn parse_uuid_arg(s: &str) -> Result<String, String> {
    uuid::Uuid::parse_str(s)
        .map(|_| s.to_string())
        .map_err(|_| format!("非法 UUID: {s}"))
}

/// 全部子命令枚举
///
/// 派生于 clap，每个变体对应一个 `vada <sub>` 子命令。
/// T-2022 ~ T-2029 任务将填充各变体的实际业务逻辑。
#[derive(Subcommand, Debug)]
pub enum Command {
    /// 检查 Vada DB 可访问性 + 显示状态
    Health,

    /// 项目管理（列表 / 详情 / 创建 / 更新 / 删除 / 归档 / 取消归档）
    #[command(subcommand)]
    Project(commands::project::ProjectAction),

    /// 任务管理（列表 / 详情 / 创建 / 更新 / 完成 / 重开 / 删除 / 改状态 / 移动）
    #[command(subcommand)]
    Task(commands::task::TaskAction),

    /// 标签管理（列表 / 创建 / 更新 / 删除）
    #[command(subcommand)]
    Tag(commands::tag::TagAction),

    /// 子任务管理（列表 / 创建 / 更新 / 切换 / 删除）
    #[command(subcommand)]
    SubTask(commands::sub_task::SubTaskAction),

    /// 项目备注管理（列表 / 详情 / 创建 / 更新 / 删除）
    #[command(subcommand)]
    Note(commands::note::NoteAction),

    /// 项目复盘管理（列表 / 详情 / 创建 / 更新 / 删除）
    #[command(subcommand)]
    Review(commands::review::ReviewAction),

    /// 合同收款节点管理（列表 / 详情 / 创建 / 更新 / 删除 / 标记收款）
    #[command(subcommand)]
    Payment(commands::payment::PaymentAction),
}

/// CLI 主调度入口（异步）
///
/// ## 参数
/// - `db`：sea-orm 异步连接（由 `bin/vada.rs` 通过 `db::connect()` 创建）
/// - `db_path`：**实际连接**的 DB 文件路径（health 等子命令据此输出真实路径，v2.30.8 · P1）
/// - `output`：输出层（`--json` 切换 JSON 模式）
/// - `command`：clap 解析后的子命令
///
/// ## 返回
/// - `Ok(())`：子命令成功执行
/// - `Err(e)`：子命令内部错误（DB / 业务 / 参数等）
///
/// ## T-2021 范围
/// run() 已是 async + 接收 db 连接；T-2022 ~ T-2029 填充各子命令实际逻辑。
pub async fn run(
    db: Arc<DatabaseConnection>,
    db_path: &Path,
    output: Output,
    command: Command,
) -> Result<()> {
    match command {
        Command::Health => commands::health::execute(db, &output, db_path).await,
        Command::Project(action) => commands::project::execute(db, &output, action).await,
        Command::Task(action) => commands::task::execute(db, &output, action).await,
        Command::Tag(action) => commands::tag::execute(db, &output, action).await,
        Command::SubTask(action) => commands::sub_task::execute(db, &output, action).await,
        Command::Note(action) => commands::note::execute(db, &output, action).await,
        Command::Review(action) => commands::review::execute(db, &output, action).await,
        Command::Payment(action) => commands::payment::execute(db, &output, action).await,
    }
}
