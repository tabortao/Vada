//! v2.33.1：本机 Web 端（桌面进程内独立端口）
//!
//! 目标：让手机通过内网穿透访问桌面端已打开的任务数据，完成
//! 「看任务 / 改状态 / 新增任务」三件日常操作。
//!
//! 设计边界（**故意的最小暴露面**）：
//! - 独立端口 `127.0.0.1:1422`，与既有 RESTful API（1421）完全隔离
//! - 只挂 Web SPA + 白名单路由；MCP / settings / 备份 / AI / 附件 /
//!   导入导出 / 报告 / 项目文档 / 评论 / 进度 / 专注 / 能耗 / 喝水 一律不挂
//! - 认证使用登录口令 + HttpOnly 会话 Cookie，不用 Bearer token
//!   （Bearer 仅保留给 CLI / 脚本走 1421）
//! - 端口被占用时明确报错，不静默换端口
//!
//! 模块拆分：
//! - [auth]    口令设置 / 登录 / 会话 / Cookie
//! - [handlers] 任务、项目、标签、SSE 事件
//! - [assets]   内嵌前端资源（app.html / JS / CSS / manifest / sw / 图标）
//! - `app.html` 移动优先 SPA 壳（脚本外置于 `/assets/*`）

mod assets;
pub(crate) mod auth;
mod handlers;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::extract::{Path, Request, State};
use axum::http::{header, HeaderName, HeaderValue};
use axum::middleware::{self, Next};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::Router;
use tokio::net::TcpListener;
use tokio::sync::{broadcast, Mutex, Semaphore};
use tracing::{error, info};

use crate::api::error::ApiError;
use crate::api::state::ApiState;
use crate::utils::error::AppError;

/// 本机监听地址（仅回环，穿透工具在本机转发即可）
pub const WEB_BIND_LOCAL: &str = "127.0.0.1";
/// 局域网监听地址（v2.35.1：设置页开启后使用）
pub const WEB_BIND_LAN: &str = "0.0.0.0";
/// Web 端固定端口（避开 Tauri dev 1420 与 RESTful API 1421）
pub const WEB_PORT: u16 = 1422;

/// 登录失败窗口：5 分钟内最多 5 次
const LOGIN_WINDOW: Duration = Duration::from_secs(300);
const LOGIN_MAX_ATTEMPTS: u32 = 5;

/// 根据设置返回监听地址
pub fn bind_addr(lan_enabled: bool) -> &'static str {
    if lan_enabled {
        WEB_BIND_LAN
    } else {
        WEB_BIND_LOCAL
    }
}

/// 运行中的 Web 服务句柄（支持运行时停止 / 切换监听地址）
pub struct WebServer {
    addr: SocketAddr,
    shutdown: Option<tokio::sync::oneshot::Sender<()>>,
    task: Option<tokio::task::JoinHandle<()>>,
}

impl WebServer {
    /// 启动 Web 服务；绑定失败返回错误（端口占用 / 地址不可用）
    pub async fn start(
        api: ApiState,
        events: broadcast::Sender<String>,
        lan_enabled: bool,
    ) -> Result<Self, AppError> {
        let bind = bind_addr(lan_enabled);
        let addr: SocketAddr = format!("{bind}:{WEB_PORT}")
            .parse()
            .map_err(|e| AppError::Other(format!("Web 服务地址解析失败: {e}")))?;

        let listener = TcpListener::bind(addr).await.map_err(|e| {
            AppError::Other(format!(
                "Web 服务绑定 {addr} 失败（端口可能被占用，请先释放该端口）: {e}"
            ))
        })?;
        let local = listener
            .local_addr()
            .map_err(|e| AppError::Other(format!("Web 服务地址读取失败: {e}")))?;

        let router = build_web_router(WebState::new(api, events));
        let (shutdown, rx) = tokio::sync::oneshot::channel::<()>();
        let task = tokio::spawn(async move {
            let server = axum::serve(
                listener,
                router.into_make_service_with_connect_info::<SocketAddr>(),
            )
            .with_graceful_shutdown(async move {
                let _ = rx.await;
            });
            if let Err(e) = server.await {
                error!("Vada Web 端异常退出: {e}");
            }
        });
        info!("Vada Web 端已启动，监听 {local}（局域网开关：{lan_enabled}）");
        Ok(Self {
            addr: local,
            shutdown: Some(shutdown),
            task: Some(task),
        })
    }

    /// 实际监听地址
    pub fn addr(&self) -> SocketAddr {
        self.addr
    }

    /// 优雅停止（等待 axum 退出，释放端口）
    pub async fn stop(&mut self) {
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
        if let Some(task) = self.task.take() {
            let _ = task.await;
        }
    }
}

/// 主网卡 IPv4（UDP connect 不发送数据，仅用于取本机出口地址）
pub fn lan_ipv4() -> Option<std::net::Ipv4Addr> {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    match socket.local_addr().ok()?.ip() {
        std::net::IpAddr::V4(ip) if !ip.is_loopback() => Some(ip),
        _ => None,
    }
}

/// 可访问的 Web 地址列表（本机 + 局域网）
pub fn web_urls(lan_enabled: bool) -> Vec<String> {
    let mut urls = vec![format!("http://127.0.0.1:{WEB_PORT}")];
    if lan_enabled {
        if let Some(ip) = lan_ipv4() {
            urls.push(format!("http://{ip}:{WEB_PORT}"));
        }
    }
    urls
}

/// 单 IP 登录失败计数
#[derive(Clone, Copy)]
pub struct LoginAttempt {
    pub count: u32,
    pub window_start: Instant,
}

/// Web 路由共享状态
#[derive(Clone)]
pub struct WebState {
    /// 复用既有服务层（数据库连接 / AppHandle）
    pub api: ApiState,
    /// 会话表：SHA-256(token) → 过期时间（内存态，重启即失效）
    pub sessions: Arc<Mutex<HashMap<String, Instant>>>,
    /// 登录失败限流表：IP → 窗口计数
    pub attempts: Arc<Mutex<HashMap<String, LoginAttempt>>>,
    /// SSE 事件广播（桌面事件 + Web 写入都会推送）
    pub events: broadcast::Sender<String>,
    /// Argon2 哈希并发闸门（默认参数约 19MB 内存/次）
    pub hash_sem: Arc<Semaphore>,
}

impl WebState {
    pub fn new(api: ApiState, events: broadcast::Sender<String>) -> Self {
        Self {
            api,
            sessions: Arc::new(Mutex::new(HashMap::new())),
            attempts: Arc::new(Mutex::new(HashMap::new())),
            events,
            hash_sem: Arc::new(Semaphore::new(2)),
        }
    }
}

/// 启动 Web 服务（绑定失败返回错误，由调用方 `tracing::error!` 明确记录）
/// 构造 Web Router（白名单路由）
pub fn build_web_router(state: WebState) -> Router {
    // 需要登录才能访问的接口
    let protected = Router::new()
        .route("/api/v1/events", get(handlers::events))
        .route(
            "/api/v1/tasks",
            get(handlers::list_tasks).post(handlers::create_task),
        )
        .route(
            "/api/v1/tasks/:id",
            get(handlers::get_task)
                .patch(handlers::update_task)
                .delete(handlers::delete_task),
        )
        .route(
            "/api/v1/tasks/:id/status",
            patch(handlers::set_task_status),
        )
        .route(
            "/api/v1/tasks/:id/restore",
            post(handlers::restore_task),
        )
        .route("/api/v1/web/statuses", get(handlers::list_statuses))
        .route("/api/v1/projects", get(handlers::list_projects))
        .route("/api/v1/tags", get(handlers::list_tags))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            require_session,
        ));

    Router::new()
        .route("/api/v1/health", get(handlers::health))
        .route("/api/v1/web/auth/state", get(auth::state))
        .route("/api/v1/web/auth/setup", post(auth::setup))
        .route("/api/v1/web/auth/login", post(auth::login))
        .route("/api/v1/web/auth/logout", post(auth::logout))
        .route("/api/v1/web/auth/me", get(auth::me))
        .merge(protected)
        .route("/assets/*path", get(static_asset))
        .route("/icons/*path", get(static_icon))
        .route("/manifest.webmanifest", get(manifest))
        .route("/sw.js", get(service_worker))
        .route("/", get(index))
        .fallback(fallback)
        .layer(middleware::from_fn_with_state(state.clone(), csrf_guard))
        .layer(middleware::from_fn(security_headers))
        .with_state(state)
}

/// 内嵌 SPA 入口
async fn index() -> Html<&'static str> {
    Html(assets::INDEX_HTML)
}

/// `/assets/*` 静态资源
async fn static_asset(Path(path): Path<String>) -> Response {
    assets::serve(&format!("/assets/{path}"))
}

/// `/icons/*` 静态图标
async fn static_icon(Path(path): Path<String>) -> Response {
    assets::serve(&format!("/icons/{path}"))
}

/// PWA manifest
async fn manifest() -> Response {
    assets::serve("/manifest.webmanifest")
}

/// Service Worker（允许根作用域）
async fn service_worker() -> Response {
    assets::serve("/sw.js")
}

/// 未命中路由：
/// - `/api/*` 明确 404（未挂载的设置 / 附件 / 报告等不能被 SPA 掩盖成 200）
/// - `/assets`、`/icons`、`/sw.js`、`/manifest.webmanifest` 未命中同样 404
/// - 其余路径返回 SPA，交给前端
async fn fallback(uri: axum::http::Uri) -> Response {
    let path = uri.path();
    let is_static = path.starts_with("/assets/")
        || path.starts_with("/icons/")
        || path == "/sw.js"
        || path == "/manifest.webmanifest";
    if path.starts_with("/api/") || is_static {
        ApiError::NotFound("资源不存在".into()).into_response()
    } else {
        Html(assets::INDEX_HTML).into_response()
    }
}

/// 会话校验中间件
async fn require_session(
    State(state): State<WebState>,
    req: Request,
    next: Next,
) -> Response {
    let ok = match auth::extract_session_token(req.headers()) {
        Some(raw) => auth::session_valid(&state, &raw).await,
        None => false,
    };
    if ok {
        next.run(req).await
    } else {
        ApiError::Unauthorized("登录已失效，请重新登录".into()).into_response()
    }
}

/// CSRF 防护：
/// - 所有非 GET/HEAD/OPTIONS 请求必须带 `X-Requested-With: vada-web`
/// - 若浏览器带 `Origin`，其 host 必须与 `Host` / `X-Forwarded-Host` 一致
///
/// 内网穿透场景下浏览器 Origin 是公网域名，隧道会原样或经
/// `X-Forwarded-Host` 转发，二者任一匹配即可。
async fn csrf_guard(
    State(_state): State<WebState>,
    req: Request,
    next: Next,
) -> Response {
    let method = req.method().clone();
    if matches!(
        method,
        axum::http::Method::GET | axum::http::Method::HEAD | axum::http::Method::OPTIONS
    ) {
        return next.run(req).await;
    }

    let ok_requested = req
        .headers()
        .get("x-requested-with")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.eq_ignore_ascii_case("vada-web"))
        .unwrap_or(false);
    if !ok_requested {
        return ApiError::Invalid("缺少 X-Requested-With: vada-web 请求头".into())
            .into_response();
    }

    if let Some(origin) = req
        .headers()
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
    {
        let origin_host = origin
            .split("://")
            .nth(1)
            .unwrap_or(origin)
            .split('/')
            .next()
            .unwrap_or("");
        let host = req
            .headers()
            .get(header::HOST)
            .and_then(|v| v.to_str().ok());
        let forwarded = req
            .headers()
            .get("x-forwarded-host")
            .and_then(|v| v.to_str().ok());
        let matched = host
            .map(|h| h.eq_ignore_ascii_case(origin_host))
            .unwrap_or(false)
            || forwarded
                .map(|h| h.eq_ignore_ascii_case(origin_host))
                .unwrap_or(false);
        if !matched {
            return ApiError::Invalid("请求来源校验失败".into()).into_response();
        }
    }

    next.run(req).await
}

/// 安全响应头 + API 禁止缓存
async fn security_headers(req: Request, next: Next) -> Response {
    let is_api = req.uri().path().starts_with("/api/");
    let mut res = next.run(req).await;
    let headers = res.headers_mut();

    headers.insert(
        HeaderName::from_static("x-content-type-options"),
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        HeaderName::from_static("x-frame-options"),
        HeaderValue::from_static("DENY"),
    );
    headers.insert(
        HeaderName::from_static("referrer-policy"),
        HeaderValue::from_static("no-referrer"),
    );
    // v2.35.0：脚本全部外置后收紧为 `script-src 'self'`；样式仍允许内联
    // （JS 设置项目颜色 / 进度条宽度），并放开 worker / manifest 供 PWA 使用
    headers.insert(
        HeaderName::from_static("content-security-policy"),
        HeaderValue::from_static(
            "default-src 'self'; \
             script-src 'self'; \
             style-src 'self' 'unsafe-inline'; \
             img-src 'self' data:; \
             connect-src 'self'; \
             font-src 'self'; \
             manifest-src 'self'; \
             worker-src 'self'; \
             frame-ancestors 'none'; \
             base-uri 'none'; \
             form-action 'self'",
        ),
    );
    if is_api {
        headers.insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        );
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bind_addr_switches_between_local_and_lan() {
        assert_eq!(bind_addr(false), "127.0.0.1");
        assert_eq!(bind_addr(true), "0.0.0.0");
    }

    #[test]
    fn web_urls_always_contains_local_address() {
        let local_only = web_urls(false);
        assert_eq!(local_only, vec![format!("http://127.0.0.1:{WEB_PORT}")]);

        let lan = web_urls(true);
        assert!(lan[0].contains("127.0.0.1"));
        assert!(lan.len() <= 2);
    }
}
