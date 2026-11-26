//! 日志初始化
//!
//! ## 职责
//! - 同时输出到 **控制台**（dev 调试）与 **数据目录 `logs/vada.log`**（用户机器排障）
//! - 注册 panic hook，把 panic 信息落盘（release 使用 `panic = "abort"` + GUI 子系统，
//!   否则崩溃现场完全不可见）
//!
//! ## 为什么要落盘（v2.30.8）
//! 旧实现只输出 stdout，而 release 构建 `windows_subsystem = "windows"`，
//! 用户机器上没有任何控制台，所有 `tracing::error!` 都会被丢弃。
//!
//! ## 调用约定
//! 必须在解析出数据目录之后调用一次（见 `lib.rs` setup 阶段）。
//! 重复调用会被 `OnceLock` / `try_init` 忽略，不会 panic。

use std::io::IsTerminal;
use std::path::Path;
use std::sync::OnceLock;

use tracing_appender::non_blocking::WorkerGuard;

/// 日志 guard：必须活到进程结束，否则后台写盘线程会被提前回收
static LOG_GUARD: OnceLock<WorkerGuard> = OnceLock::new();

/// 初始化日志（控制台 + 文件）并安装 panic hook
///
/// 参数：`log_dir` 日志目录（通常为 `<data_dir>/logs`），不存在时自动创建。
pub fn init(log_dir: &Path) {
    use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

    let env_filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));

    // 文件层：按天滚动，写入 <data_dir>/logs/vada.log
    if let Err(e) = std::fs::create_dir_all(log_dir) {
        // 此时日志系统尚未就绪，只能退化为 eprintln（dev 可见）
        eprintln!("[logger] 创建日志目录失败 {}: {e}", log_dir.display());
    }
    let file_appender = tracing_appender::rolling::daily(log_dir, "vada.log");
    let (file_writer, guard) = tracing_appender::non_blocking(file_appender);
    let _ = LOG_GUARD.set(guard);

    let file_layer = fmt::layer()
        .with_target(true)
        .with_level(true)
        .with_ansi(false)
        .with_file(false)
        .with_line_number(false)
        .with_writer(file_writer);

    // 控制台层：保留旧行为（dev 下彩色）
    let console_layer = fmt::layer()
        .with_target(true)
        .with_level(true)
        .with_ansi(std::io::stdout().is_terminal())
        .with_writer(std::io::stdout);

    // try_init：重复初始化（测试/热重启）不 panic
    let _ = tracing_subscriber::registry()
        .with(env_filter)
        .with(console_layer)
        .with(file_layer)
        .try_init();

    install_panic_hook();
}

/// 把 panic 信息写入日志（默认 hook 在 GUI 子系统下会输出到不存在的 stderr）
fn install_panic_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let location = info
            .location()
            .map(|l| format!("{}:{}", l.file(), l.line()))
            .unwrap_or_else(|| "<unknown>".to_string());
        let payload = info
            .payload()
            .downcast_ref::<&str>()
            .map(|s| s.to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "<non-string panic payload>".to_string());
        tracing::error!("[panic] {payload} @ {location}");
        default_hook(info);
    }));
}
