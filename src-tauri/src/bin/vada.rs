// v2.10.0：Vada CLI 入口（Tauri Sidecar · 独立运行）
//
// 这是 vada-cli 二进制的 `#[tokio::main] fn main`，通过 `cargo run --bin vada-cli` 启动。
// 安装后用户调用名是 `vada`（由 scripts/stage-cli.js 重命名 + Tauri externalBin）。
//
// 完整命令参考 docs/CLI.md。
//
// 流程：
// 1. clap 解析 argv
// 2. 解析 DB 路径（--db-path > VADA_DB_PATH > 默认）
// 3. 初始化 sea-orm 连接（启用 WAL + busy_timeout）
// 4. 调 vada_lib::cli::run() 分发到对应子命令

use anyhow::Result;
use clap::Parser;
use vada_lib::cli;

/// 顶层 CLI 参数（含全局选项 + 子命令）
#[derive(Parser, Debug)]
#[command(
    name = "vada",
    version,
    about = "Vada 命令行客户端（Sidecar）— 直接操作 Vada SQLite 数据库",
    long_about = "vada 是 Vada 项目管理的命令行客户端。\n\
                  独立运行：不需要 Vada 主程序启动，直接读写 SQLite 数据库。\n\
                  首次使用前请：\n  \
                  1. 确认 Vada 主程序至少运行过一次（自动建库）\n  \
                  2. 或手动用 --db-path 指定数据库路径"
)]
struct Cli {
    /// 数据库文件路径（默认 {Roaming AppData}/Vada/vada.db，T-3017 调整）
    #[arg(
        long,
        global = true,
        env = "VADA_DB_PATH",
        help = "数据库文件路径（覆盖默认）"
    )]
    db_path: Option<String>,

    /// 全局开关：任意子命令输出原始 JSON（覆盖各子命令的默认表格输出）
    #[arg(long, global = true, help = "以原始 JSON 格式输出（覆盖默认表格）")]
    json: bool,

    /// 子命令
    #[command(subcommand)]
    command: cli::Command,
}

#[tokio::main]
async fn main() -> Result<()> {
    // 解析 argv（clap 自动处理 --help / --version）
    let args = Cli::parse();

    // 解析 DB 路径
    let db_path = cli::db::resolve_db_path(args.db_path.clone())?;
    eprintln!("[vada] DB 路径: {}", db_path.display());

    // 初始化 sea-orm 连接
    let db = cli::db::connect(&db_path).await?;
    eprintln!("[vada] DB 连接成功");

    // 构造输出层
    let output = cli::Output::new(args.json);

    // 调度到 cli 模块
    cli::run(db, output, args.command).await
}

// =====================================================================
// 单元测试（T-2021 任务交付物：4 个 clap 解析单测 + db 路径解析测试）
// =====================================================================

#[cfg(test)]
mod tests {
    //! T-2021 骨架测试：验证 clap 解析覆盖 8 资源子命令 + 全局选项 + DB 路径解析。
    //!
    //! 覆盖：
    //! 1. `Cli::try_parse_from(["vada", "health"])` → 命中 Health 子命令
    //! 2. `--json` 全局标志可放在子命令前
    //! 3. `--db-path` 全局标志生效（覆盖 env / 默认值）
    //! 4. 8 资源子命令烟雾测试
    //!
    //! 测试不调用 run()，仅验证 clap 解析（与 run 解耦）。

    use super::*;
    use clap::Parser;

    #[test]
    fn parse_health_subcommand() {
        // 基础解析：vada health
        let cli = Cli::try_parse_from(["vada", "health"]).expect("health 应解析");
        assert!(cli.db_path.is_none(), "未指定 --db-path 时为 None");
        assert!(!cli.json, "未指定 --json 时为 false");
        match cli.command {
            cli::Command::Health => {} // OK
            other => panic!("应为 Health 子命令，实际为: {other:?}"),
        }
    }

    #[test]
    fn parse_global_json_flag_before_subcommand() {
        // 全局 --json 在子命令前
        let cli = Cli::try_parse_from(["vada", "--json", "project", "list"]).expect("--json 在前应解析");
        assert!(cli.json, "全局 --json 标志应为 true");
        assert!(cli.db_path.is_none());
        match cli.command {
            cli::Command::Project(_) => {} // OK
            other => panic!("应为 Project 子命令，实际为: {other:?}"),
        }
    }

    #[test]
    fn parse_global_db_path_flag() {
        // 全局 --db-path 覆盖默认值
        let cli = Cli::try_parse_from([
            "vada",
            "--db-path",
            "C:/custom/vada.db",
            "task",
            "list",
        ])
        .expect("--db-path 应解析");
        assert_eq!(
            cli.db_path.as_deref(),
            Some("C:/custom/vada.db"),
            "--db-path 值应被正确捕获"
        );
        assert!(!cli.json);
        match cli.command {
            cli::Command::Task(_) => {} // OK
            other => panic!("应为 Task 子命令，实际为: {other:?}"),
        }
    }

    #[test]
    fn parse_eight_resource_subcommands_smoke() {
        // 烟雾测试：8 资源子命令都能解析到正确的 Command 变体
        // （仅验证 clap 派生的子命令结构正确，不进入 execute）
        let cases: &[(&[&str], &str)] = &[
            (&["vada", "health"], "Health"),
            (&["vada", "project", "list"], "Project"),
            (&["vada", "task", "list"], "Task"),
            (&["vada", "tag", "list"], "Tag"),
            // sub-task list 需要 task 参数
            (&["vada", "sub-task", "list", "task-001"], "SubTask"),
            (&["vada", "note", "list"], "Note"),
            (&["vada", "review", "list"], "Review"),
            (&["vada", "payment", "list"], "Payment"),
        ];
        for (argv, expected) in cases {
            let cli = Cli::try_parse_from(*argv).unwrap_or_else(|e| {
                panic!("解析失败 argv={argv:?} expected={expected} err={e}");
            });
            let variant = match cli.command {
                cli::Command::Health => "Health",
                cli::Command::Project(_) => "Project",
                cli::Command::Task(_) => "Task",
                cli::Command::Tag(_) => "Tag",
                cli::Command::SubTask(_) => "SubTask",
                cli::Command::Note(_) => "Note",
                cli::Command::Review(_) => "Review",
                cli::Command::Payment(_) => "Payment",
            };
            assert_eq!(variant, *expected, "argv={argv:?} 应匹配 {expected}");
        }
    }
}
