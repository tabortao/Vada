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

/// 从原始 argv 探测是否启用 `--json`
///
/// clap 解析失败时拿不到 `args.json`，但错误输出格式仍需与用户意图一致，
/// 因此直接扫描进程参数（全局选项，位置任意）。
fn argv_has_json() -> bool {
    std::env::args_os()
        .skip(1)
        .any(|a| a == std::ffi::OsStr::new("--json"))
}

/// clap 解析错误统一处理（v2.30.8 · P2/P4）
///
/// - `--help` / `--version`：交给 clap 打印，退出码 0（语义不变）
/// - 值校验失败（`--priority 9`、非法 UUID）：结构化 `invalid_argument` + 退出码 3
/// - 其它用法错误：保持 clap 默认输出 + 退出码 2（行为不变）
fn exit_on_clap_error(e: clap::Error, json_mode: bool) -> ! {
    use clap::error::ErrorKind;
    match e.kind() {
        ErrorKind::DisplayHelp | ErrorKind::DisplayVersion => {
            let _ = e.print();
            std::process::exit(0);
        }
        ErrorKind::ValueValidation | ErrorKind::InvalidValue => {
            // 只保留首行（去掉 Usage / 提示尾巴），保证 --json 下是单条可解析 JSON
            let msg = first_line_without_prefix(&e.to_string());
            let err = anyhow::Error::new(cli::error::CliError::Arg(msg));
            let (line, code) = cli::error::render_error(&err, json_mode);
            eprintln!("{line}");
            std::process::exit(code);
        }
        _ => {
            let _ = e.print();
            std::process::exit(2);
        }
    }
}

/// 取 clap 错误消息首行并去掉 `error: ` 前缀
fn first_line_without_prefix(raw: &str) -> String {
    let first = raw.lines().next().unwrap_or("参数校验失败").trim();
    let stripped = first.strip_prefix("error:").unwrap_or(first).trim();
    if stripped.is_empty() {
        "参数校验失败".to_string()
    } else {
        stripped.to_string()
    }
}

#[tokio::main]
async fn main() {
    // 解析 argv（clap 自动处理 --help / --version）
    let json_mode = argv_has_json();
    let args = match Cli::try_parse() {
        Ok(a) => a,
        Err(e) => exit_on_clap_error(e, json_mode),
    };
    // v2.30.8：错误统一走结构化输出 + 稳定退出码（旧的 `Result<()>` 会固定退出码 1，
    // 且只打印裸字符串）。成功路径行为不变。
    let json_mode = args.json;
    if let Err(e) = run_cli(args).await {
        let (line, exit_code) = cli::error::render_error(&e, json_mode);
        eprintln!("{line}");
        std::process::exit(exit_code);
    }
}

async fn run_cli(args: Cli) -> Result<()> {
    // 解析 DB 路径
    let db_path = cli::db::resolve_db_path(args.db_path.clone())?;
    // --json 模式保持 stderr 纯净，避免污染结构化错误输出
    if !args.json {
        eprintln!("[vada] DB 路径: {}", db_path.display());
    }

    // 初始化 sea-orm 连接
    let db = cli::db::connect(&db_path).await?;
    if !args.json {
        eprintln!("[vada] DB 连接成功");
    }

    // 构造输出层
    let output = cli::Output::new(args.json);

    // 调度到 cli 模块（传入实际 DB 路径，health 等子命令据此输出真实路径）
    cli::run(db, &db_path, output, args.command).await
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
            // sub-task list 需要 task 参数（P4 后 ID 必须是合法 UUID）
            (
                &["vada", "sub-task", "list", "11111111-1111-4111-8111-111111111111"],
                "SubTask",
            ),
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

    /// P2：`--priority` 超出 0..=3 必须在 clap 层被拒绝（ValueValidation）
    #[test]
    fn parse_priority_out_of_range_rejected() {
        let cases: &[&[&str]] = &[
            &["vada", "task", "create", "--title", "x", "--priority", "9"],
            &["vada", "task", "list", "--priority", "9"],
            // 负数需用 `=` 形式，否则 clap 会把它当作未知选项（UnknownArgument）
            &["vada", "task", "create", "--title", "x", "--priority=-1"],
        ];
        for argv in cases {
            let err = Cli::try_parse_from(*argv).expect_err("超范围 priority 应解析失败");
            assert_eq!(
                err.kind(),
                clap::error::ErrorKind::ValueValidation,
                "argv={argv:?} 应为值校验失败"
            );
        }
    }

    /// P2：0..=3 边界值应正常解析
    #[test]
    fn parse_priority_boundary_accepted() {
        for p in ["0", "1", "2", "3"] {
            let argv = ["vada", "task", "create", "--title", "x", "--priority", p];
            assert!(
                Cli::try_parse_from(argv).is_ok(),
                "priority={p} 应被接受"
            );
        }
    }

    /// P4：非法 UUID 在 clap 层被拒绝（后续渲染为 invalid_argument / 退出码 3）
    #[test]
    fn parse_invalid_uuid_rejected() {
        let cases: &[&[&str]] = &[
            &["vada", "task", "get", "abc"],
            &["vada", "task", "complete", "not-a-uuid"],
            &["vada", "project", "get", "123"],
            &["vada", "task", "list", "--project", "abc"],
            &["vada", "tag", "delete", "xyz", "--yes"],
        ];
        for argv in cases {
            let err = Cli::try_parse_from(*argv).expect_err("非法 UUID 应解析失败");
            assert_eq!(
                err.kind(),
                clap::error::ErrorKind::ValueValidation,
                "argv={argv:?} 应为值校验失败"
            );
        }
    }

    /// P4：合法 UUID（含大写）应正常解析
    #[test]
    fn parse_valid_uuid_accepted() {
        let argv = [
            "vada",
            "task",
            "get",
            "0E4B0FD3-E2AF-4EA5-8FA8-E8EAFD55AB77",
        ];
        assert!(Cli::try_parse_from(argv).is_ok());
    }

    /// P3/P2：clap 错误消息归一化只保留首行且去掉 `error: ` 前缀
    #[test]
    fn normalize_clap_message_first_line() {
        let raw = "error: invalid value '9' for '--priority <PRIORITY>': 9 is not in 0..=3\n\nFor more information, try '--help'.\n";
        assert_eq!(
            first_line_without_prefix(raw),
            "invalid value '9' for '--priority <PRIORITY>': 9 is not in 0..=3"
        );
        assert_eq!(first_line_without_prefix(""), "参数校验失败");
    }

    /// P3/P2：错误消息 → `CliError::Arg` → `invalid_argument` + 退出码 3
    #[test]
    fn value_error_maps_to_invalid_argument_exit_3() {
        let err = anyhow::Error::new(cli::error::CliError::Arg("非法 UUID: abc".into()));
        let (line, code) = cli::error::render_error(&err, true);
        assert_eq!(code, 3);
        let v: serde_json::Value = serde_json::from_str(&line).expect("应为单条合法 JSON");
        assert_eq!(v["error"]["code"], "invalid_argument");
    }
}
