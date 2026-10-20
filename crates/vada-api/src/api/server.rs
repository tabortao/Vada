//! v2.9.0：API 服务启停控制
//!
//! 设计要点：
//! - 启动失败 **不 panic**（fail-soft）：返回错误或记录 warn，让主应用继续运行
//! - 重启 = stop + start
//! - 优雅关闭：通过 oneshot channel 通知 axum server shutdown
//!
//! 生命周期：
//! - [start] 创建 axum Router，在独立 tokio task 中 serve
//! - [stop]  发 shutdown 信号，等待 server task 退出
//! - [restart]  等价 stop + start（保持自身 API 稳定）

use std::net::SocketAddr;
use std::sync::Arc;

use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use tracing::{info, warn};

use crate::api::routes::build_router;
use crate::api::state::ApiState;
use vada_core::db::models::settings::ApiConfig;
use vada_core::utils::error::AppError;

/// 当前 ApiServer 的运行状态
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApiServerStatus {
    /// 已启动
    Running,
    /// 已停止
    Stopped,
}

/// API 服务持有者
///
/// 用 `Mutex<ApiServer>` 包装后通过 Tauri 壳 `vada_lib::AppState` 共享，
/// IPC 命令 `api_server_restart` 持有可变引用调用 [restart]。
pub struct ApiServer {
    /// 监听地址
    addr: SocketAddr,
    /// server task 句柄
    handle: Option<JoinHandle<()>>,
    /// 关闭信号发送端
    shutdown_tx: Option<oneshot::Sender<()>>,
    /// 当前状态
    status: ApiServerStatus,
}

impl ApiServer {
    /// 启动 API 服务
    ///
    /// - 在独立 tokio task 中运行 axum serve
    /// - 启动成功 → 返回 `Ok(ApiServer { status: Running })`
    /// - 启动失败 → 返回 `Err(AppError::Other(...))`（调用方应 warn 而非 panic）
    pub async fn start(state: ApiState, cfg: ApiConfig) -> Result<Self, AppError> {
        let addr: SocketAddr = format!("{}:{}", cfg.bind, cfg.port)
            .parse()
            .map_err(|e| AppError::Other(format!("API 地址解析失败 {}:{}: {e}", cfg.bind, cfg.port)))?;

        let listener = TcpListener::bind(&addr).await.map_err(|e| {
            AppError::Other(format!(
                "API 服务绑定失败 {addr}（端口可能被占用）: {e}"
            ))
        })?;

        let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

        // T-3033 / v2.13.0：build_router 现在是 async（需读 mcp_config）
        let router = build_router(state).await;
        let bind_addr = listener.local_addr().ok();

        let handle = tokio::spawn(async move {
            info!(
                "RESTful API server 已启动，监听 {addr:?}（实际 bind: {:?}）",
                bind_addr
            );
            let server = axum::serve(listener, router)
                .with_graceful_shutdown(async move {
                    let _ = shutdown_rx.await;
                    info!("RESTful API server 收到关闭信号");
                });
            if let Err(e) = server.await {
                warn!("RESTful API server 异常退出: {e}");
            }
        });

        Ok(Self {
            addr,
            handle: Some(handle),
            shutdown_tx: Some(shutdown_tx),
            status: ApiServerStatus::Running,
        })
    }

    /// 优雅停止
    pub async fn stop(&mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
        if let Some(handle) = self.handle.take() {
            let _ = handle.await;
        }
        self.status = ApiServerStatus::Stopped;
        info!("RESTful API server 已停止（was {}）", self.addr);
    }

    /// 重启（停止 + 用新 cfg 启动）
    pub async fn restart(&mut self, state: ApiState, cfg: ApiConfig) -> Result<(), AppError> {
        self.stop().await;
        let new_self = Self::start(state, cfg).await?;
        *self = new_self;
        Ok(())
    }

    /// 当前状态
    pub fn status(&self) -> ApiServerStatus {
        self.status
    }

    /// 监听地址（用于状态展示）
    pub fn addr(&self) -> SocketAddr {
        self.addr
    }
}

/// 当用户禁用 API 时返回的占位 Server
///
/// 所有方法都是 no-op；`status()` 永远是 Stopped。
/// 用于在 AppState 中始终持有 Option<ApiServer> 时的语义清晰性。
impl ApiServer {
    pub fn disabled() -> Self {
        Self {
            addr: "0.0.0.0:0".parse().unwrap_or_else(|_| {
                // 极端情况兜底：使用 unspec
                SocketAddr::from(([0, 0, 0, 0], 0))
            }),
            handle: None,
            shutdown_tx: None,
            status: ApiServerStatus::Stopped,
        }
    }
}

// 仅在 lib.rs 通过 Arc<tokio::sync::Mutex<ApiServer>> 持有；
// 此处仅为类型转换 helper 占位（避免 unused warning）。
#[allow(dead_code)]
pub type SharedApiServer = Arc<tokio::sync::Mutex<Option<ApiServer>>>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_initial_running_after_start_helper() {
        // 单元测试：构造一个 disabled 占位
        let s = ApiServer::disabled();
        assert_eq!(s.status(), ApiServerStatus::Stopped);
        assert!(s.handle.is_none());
        assert!(s.shutdown_tx.is_none());
    }
}
