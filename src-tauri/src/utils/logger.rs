//! 日志初始化（v2.31.0 / T-3126）
//!
//! ## 职责
//! - 同时输出到 **控制台**（dev 调试）与 **数据目录 `logs/vada.log.*`**（用户机器排障）
//! - 按天滚动，**只保留最近 31 天**（`max_log_files` + 启动时按 mtime 清理双保险）
//! - 注册 panic hook，把 panic 信息落盘（release 使用 `panic = "abort"` + GUI 子系统，
//!   否则崩溃现场完全不可见）
//!
//! ## 为什么默认过滤要压掉 sqlx（T-3126）
//! v2.31.0 之前默认只写 `info`，导致两个噪音源把单日日志放大到 100MB+：
//! 1. `sqlx::query` 把**每条 SQL 的完整语句**以 INFO 打印（占日志 80% 以上）；
//! 2. 提醒轮询每 30s 对每个任务打印多条 INFO。
//! 现在默认过滤为 `info,sqlx=warn,hyper=warn,reqwest=warn,tao=warn,wry=warn`，
//! 业务日志仍保留 INFO，SQL / HTTP / 窗口框架只在 WARN 及以上才落盘。
//! 需要排查 SQL 时显式设置 `RUST_LOG=info,sqlx=info` 即可恢复。
//!
//! ## 调用约定
//! 必须在解析出数据目录之后调用一次（见 `lib.rs` setup 阶段）。
//! 重复调用会被 `OnceLock` / `try_init` 忽略，不会 panic。

use std::fs;
use std::io::IsTerminal;
use std::path::Path;
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};

use tracing_appender::non_blocking::WorkerGuard;

/// 日志 guard：必须活到进程结束，否则后台写盘线程会被提前回收
static LOG_GUARD: OnceLock<WorkerGuard> = OnceLock::new();

/// 日志保留天数：超过 31 天的 `vada.log.*` 会在启动时删除
pub const LOG_RETENTION_DAYS: u64 = 31;

/// 默认日志过滤（v2.31.0 / T-3126）
///
/// 优先尊重用户/开发者的 `RUST_LOG`；未设置时使用压制噪音源的默认值。
fn default_env_filter() -> tracing_subscriber::EnvFilter {
    use tracing_subscriber::EnvFilter;
    EnvFilter::try_from_default_env().unwrap_or_else(|_| {
        EnvFilter::new("info,sqlx=warn,hyper=warn,reqwest=warn,tao=warn,wry=warn")
    })
}

/// 初始化日志（控制台 + 文件）并安装 panic hook
///
/// 参数：`log_dir` 日志目录（通常为 `<data_dir>/logs`），不存在时自动创建。
pub fn init(log_dir: &Path) {
    use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt};

    let env_filter = default_env_filter();

    // 文件层：按天滚动，最多保留 31 个文件（tracing-appender 在启动时按数量清理）
    if let Err(e) = fs::create_dir_all(log_dir) {
        // 此时日志系统尚未就绪，只能退化为 eprintln（dev 可见）
        eprintln!("[logger] 创建日志目录失败 {}: {e}", log_dir.display());
    }
    cleanup_expired_logs(log_dir);
    let file_appender = match tracing_appender::rolling::Builder::new()
        .rotation(tracing_appender::rolling::Rotation::DAILY)
        .filename_prefix("vada.log")
        .max_log_files(LOG_RETENTION_DAYS as usize)
        .build(log_dir)
    {
        Ok(appender) => appender,
        Err(e) => {
            eprintln!("[logger] 初始化日志滚动失败，退化为单文件: {e}");
            tracing_appender::rolling::never(log_dir, "vada.log")
        }
    };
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

/// 启动时删除超过 [`LOG_RETENTION_DAYS`] 天的 `vada.log*` 文件
///
/// `tracing-appender` 的 `max_log_files` 只按**数量**清理，且仅在其滚动时生效；
/// 这里再按修改时间兜底，确保「超过一个月自动删除」在长期不重启的机器上也成立。
fn cleanup_expired_logs(log_dir: &Path) {
    let Some(cutoff) =
        SystemTime::now().checked_sub(Duration::from_secs(LOG_RETENTION_DAYS * 86_400))
    else {
        return;
    };
    cleanup_logs_before(log_dir, cutoff);
}

/// 删除 `vada.log*` 中修改时间早于 `cutoff` 的文件（抽出来便于单测注入时间）
fn cleanup_logs_before(log_dir: &Path, cutoff: SystemTime) {
    let Ok(entries) = fs::read_dir(log_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with("vada.log") {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        if meta.modified().map(|m| m < cutoff).unwrap_or(false) {
            if let Err(e) = fs::remove_file(entry.path()) {
                eprintln!(
                    "[logger] 删除过期日志失败 {}: {e}",
                    entry.path().display()
                );
            }
        }
    }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleanup_removes_expired_logs_only() {
        let dir = tempfile::tempdir().unwrap();
        let expired = dir.path().join("vada.log.2026-01-01");
        let kept_db = dir.path().join("vada.db");
        fs::write(&expired, b"old").unwrap();
        fs::write(&kept_db, b"db").unwrap();

        // 以「未来」为基准 → 刚写入的 vada.log.* 也视为过期
        cleanup_logs_before(dir.path(), SystemTime::now() + Duration::from_secs(3600));

        assert!(!expired.exists(), "过期日志必须被删除");
        assert!(kept_db.exists(), "非日志文件绝不能删除");
    }

    #[test]
    fn cleanup_keeps_recent_logs() {
        let dir = tempfile::tempdir().unwrap();
        let recent = dir.path().join("vada.log.2026-11-26");
        fs::write(&recent, b"new").unwrap();

        // 以「过去」为基准 → 刚写入的文件应保留
        let past = SystemTime::now()
            .checked_sub(Duration::from_secs(3600))
            .unwrap();
        cleanup_logs_before(dir.path(), past);

        assert!(recent.exists(), "保留期内的日志不能被删除");
    }
}
