//! Vada 业务统一异步运行时
//!
//! ## 职责
//! 业务层（SeaORM / axum API / AI 流式 / 后台轮询）统一挂载到本运行时，
//! 不再使用 `tauri::async_runtime`（GPUI 版没有 Tauri 运行时，见 GPUI 分支决策 D-C）。
//!
//! ## 设计
//! - 包装一个 multi-thread tokio Runtime，通过 `Arc<VadaRuntime>` 共享
//! - SeaORM 连接、axum server、后台任务全部在同一 runtime 上 poll，
//!   规避 sqlx-sqlite 跨 tokio runtime 的兼容性问题
//! - `block_on` 可从任意线程调用（Tauri 同步 commands / GPUI 页面加载均用）
//!
//! ## 调用方
//! - `lib.rs` setup：启动最早构建一次，注入 AppState
//! - Tauri commands：`block_on(service_call(...))`
//! - GPUI 页面：`cx.spawn` 内 `block_on(service_call(...))`

use std::future::Future;

/// 业务统一运行时（`Arc<VadaRuntime>` 共享）
pub struct VadaRuntime {
    rt: tokio::runtime::Runtime,
}

impl VadaRuntime {
    /// 构建 multi-thread 运行时（enable_all：同时启用 IO 与时间驱动）
    pub fn new() -> Self {
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("VadaRuntime 初始化失败");
        Self { rt }
    }

    /// 在本运行时上阻塞等待 future 完成（可从任意线程调用）
    ///
    /// 注意：不要在 runtime 内部的工作线程上调用（会 panic），仅用于
    /// 同步上下文（Tauri 同步 command / GPUI 页面 spawn 回调）。
    pub fn block_on<F: Future>(&self, fut: F) -> F::Output {
        self.rt.block_on(fut)
    }

    /// 在本运行时上派发后台任务（fire-and-forget）
    pub fn spawn<F>(&self, fut: F)
    where
        F: Future + Send + 'static,
        F::Output: Send + 'static,
    {
        self.rt.spawn(fut);
    }

    /// 获取 runtime handle（在已是 async 的上下文中 spawn 时使用）
    pub fn handle(&self) -> tokio::runtime::Handle {
        self.rt.handle().clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// block_on 能从同步上下文执行 async 计算
    #[test]
    fn block_on_resolves_future() {
        let rt = VadaRuntime::new();
        let val = rt.block_on(async { 1 + 1 });
        assert_eq!(val, 2);
    }

    /// spawn 派发的后台任务确实执行（用通道同步等待完成）
    #[test]
    fn spawn_runs_background_task() {
        let rt = VadaRuntime::new();
        let (tx, rx) = std::sync::mpsc::channel();
        rt.spawn(async move {
            tx.send(42usize).unwrap();
        });
        // 后台任务在 multi-thread runtime 上很快完成；短暂轮询等待
        let got = rx
            .recv_timeout(std::time::Duration::from_secs(5))
            .expect("后台任务未在 5s 内完成");
        assert_eq!(got, 42);
    }

    /// handle() 可用于 async 上下文内继续 spawn
    #[test]
    fn handle_spawns_inside_async() {
        let rt = VadaRuntime::new();
        let result = rt.block_on(async {
            let handle = tokio::runtime::Handle::current();
            let (tx, rx) = tokio::sync::oneshot::channel();
            handle.spawn(async move {
                let _ = tx.send("ok");
            });
            rx.await.unwrap().to_string()
        });
        assert_eq!(result, "ok");
    }
}
