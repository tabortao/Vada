use std::io::IsTerminal;

/// 初始化日志
pub fn init() {
    use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

    let env_filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));

    let enable_color = std::io::stdout().is_terminal();

    let fmt_layer = fmt::layer()
        .with_target(true)
        .with_level(true)
        .with_ansi(enable_color)
        .with_file(false)
        .with_line_number(false);

    tracing_subscriber::registry()
        .with(env_filter)
        .with(fmt_layer)
        .init();
}
