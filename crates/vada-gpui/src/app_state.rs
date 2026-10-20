//! GPUI 版全局应用状态（阶段 5 / 2026-10-20）
//!
//! 职责：
//! - 持有与 Tauri 版 `AppState` 等价的业务资源：VadaRuntime / rusqlite 池 /
//!   SeaORM 连接 / SettingsService / data_dir / EventSink
//! - 以 GPUI `Global` 挂载到 App，页面通过 [`VadaApp::global`] 访问
//! - 提供 [`spawn_db`]：页面通用的「service 调用派发到 VadaRuntime」加载器，
//!   避免每页重复样板；DB 工作在 tokio 线程执行，主线程仅回调更新（不阻塞 UI）
//!
//! 初始化顺序与 Tauri 壳 lib.rs setup 一致（决策 D-C：全部挂 VadaRuntime）：
//! logger → data_dir → pending restore → init_pool → migrations → init_sea
//! → settings bootstrap → 后台任务（SOUL / 技能 bootstrap）

use std::path::PathBuf;
use std::sync::Arc;

use gpui_kit::{Context, Global};
use sea_orm::DatabaseConnection;
use vada_core::db::DbPool;
use vada_core::services::settings_service::SettingsService;
use vada_core::utils::event_sink::EventSink;
use vada_core::utils::runtime::VadaRuntime;

/// GPUI 版应用状态（构造后经 [`VadaApp`] 包装挂为 GPUI Global）
pub struct AppState {
    /// 业务统一异步运行时（SeaORM / 后台任务同源 poll，决策 D-C）
    pub runtime: Arc<VadaRuntime>,
    /// 旧 rusqlite 连接池（settings 等仍在用；GPUI 页面暂未直接访问）
    #[allow(dead_code)]
    pub db: Arc<DbPool>,
    /// SeaORM 异步连接（projects / tasks 等已迁移模块）
    pub sea: Arc<DatabaseConnection>,
    /// 设置服务（主题 / AI / API 等配置读写）
    pub settings: Arc<SettingsService>,
    /// 应用数据目录（`%AppData%\Vada\`）
    pub data_dir: PathBuf,
    /// UI 事件通知抽象（GPUI 版初期为日志 no-op，后续升级为页面刷新）
    #[allow(dead_code)]
    pub sink: Arc<dyn EventSink>,
}

/// GPUI 版 [`EventSink`] 实现（阶段 5 初期：tracing 记录）
///
/// 业务层（api routes / ai tools）写操作后调用 emit；
/// 后续批次可升级为「通知当前页面刷新」的精细订阅。
pub struct GpuiEventSink;

impl EventSink for GpuiEventSink {
    fn emit(&self, event: &str, payload: serde_json::Value) {
        tracing::debug!("[gpui-sink] {event}: {payload}");
    }
}

/// AppState 的 GPUI Global 包装（页面用 [`VadaApp::global`] 取用）
pub struct VadaApp(pub Arc<AppState>);

impl Global for VadaApp {}

impl VadaApp {
    /// 读取全局应用状态（须在 main 里 [`App::set_global`] 之后调用）
    pub fn global(cx: &gpui_kit::App) -> &Self {
        cx.global::<Self>()
    }

    /// 便捷访问内部状态
    pub fn state(&self) -> &AppState {
        &self.0
    }
}

/// 初始化业务核心（复刻 Tauri 壳 setup 顺序，全部走 VadaRuntime）
///
/// 返回 `Err(字符串)` 时应用弹窗后退出（数据目录解析 / DB 迁移失败属致命错误）。
pub fn init_core() -> Result<Arc<AppState>, String> {
    // 0. 日志（与 Tauri 版一致）
    vada_core::utils::logger::init();

    // 1. 业务统一运行时：必须先于任何 SeaORM 初始化构建（连接与 poll 同源）
    let runtime = Arc::new(VadaRuntime::new());

    // 2. 解析数据目录（无 Tauri：走 core 纯函数兜底 + settings 自定义路径）
    //    注：settings 依赖 DB，此处先兜底路径；用户自定义 data_dir 的支持
    //    需先读 settings.json（rusqlite 池建立后），与 Tauri 版 resolve_data_dir
    //    的两段式逻辑一致 —— 简化为：先读 data_dir 下已有 DB 的 settings 表。
    let fallback = vada_core::utils::paths::resolve_data_dir_fallback()
        .map_err(|e| format!("解析数据目录失败: {e}"))?;
    let data_dir = resolve_data_dir_with_settings(&fallback, &runtime);
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("创建数据目录失败: {e}"))?;

    // 3. 待恢复备份替换（SQLite 未打开，无文件锁）
    if let Err(e) = vada_core::backup::restore::apply_pending_restore(&data_dir) {
        tracing::error!("apply_pending_restore 失败: {e}");
    }

    let db_path = data_dir.join("vada.db");

    // 4. rusqlite 池 + 迁移（settings 表在此建立）
    let pool = vada_core::db::init_pool(&db_path)
        .map_err(|e| format!("数据库初始化失败: {e}"))?;
    vada_core::db::migrations::run(&pool, &data_dir)
        .map_err(|e| format!("数据库迁移失败: {e}"))?;

    // 5. SeaORM 异步连接（挂 VadaRuntime）
    let sea = runtime
        .block_on(async {
            vada_core::db::init_sea(&db_path)
                .await
                .map_err(|e| format!("SeaORM 初始化失败: {e}"))
        })
        .map_err(|e| format!("{e}"))?;
    let sea = Arc::new(sea);

    // 6. settings bootstrap
    let settings_service = Arc::new(SettingsService::new(sea.clone(), data_dir.clone()));
    runtime
        .block_on(async {
            settings_service
                .bootstrap()
                .await
                .map_err(|e| format!("设置初始化失败: {e}"))
        })
        .map_err(|e| format!("{e}"))?;

    tracing::info!("Vada GPUI 核心就绪 - 数据目录: {}", data_dir.display());

    // 7. 后台 bootstrap（SOUL / 技能；失败仅告警）
    let bg_dir = data_dir.clone();
    runtime.spawn(async move {
        use vada_core::services::ai_skill_service::AiSkillService;
        use vada_core::services::ai_soul_service::AiSoulService;
        let soul = AiSoulService::new(&bg_dir);
        if let Err(e) = soul.bootstrap().await {
            tracing::warn!("AI 灵魂 bootstrap 失败: {e}");
        }
        let skill = AiSkillService::new(&bg_dir);
        if let Err(e) = skill.bootstrap().await {
            tracing::warn!("AI 技能 bootstrap 失败: {e}");
        }
    });

    Ok(Arc::new(AppState {
        runtime,
        db: pool,
        sea,
        settings: settings_service,
        data_dir,
        sink: Arc::new(GpuiEventSink),
    }))
}

/// 从已存在的 settings 表读取用户自定义 data_dir（无则用兜底目录）
///
/// 与 Tauri 版 `resolve_data_dir` 语义一致：用户设置优先，`%AppData%\Vada` 兜底。
fn resolve_data_dir_with_settings(fallback: &std::path::Path, runtime: &Arc<VadaRuntime>) -> PathBuf {
    // 兜底目录下无 DB → 首次启动，直接用兜底
    let db_path = fallback.join("vada.db");
    if !db_path.exists() {
        return fallback.to_path_buf();
    }
    // 用 VadaRuntime 开临时 SeaORM 连接读 settings（不污染主连接）
    let read = runtime.block_on(async {
        let conn = match vada_core::db::init_sea(&db_path).await {
            Ok(c) => c,
            Err(_) => return None,
        };
        let svc = SettingsService::new(Arc::new(conn), fallback.to_path_buf());
        svc.get().await.ok().and_then(|s| s.data_dir)
    });
    match read {
        Some(dir) if !dir.is_empty() => PathBuf::from(dir),
        _ => fallback.to_path_buf(),
    }
}

/// 页面通用异步任务：把 service future 派发到 VadaRuntime，完成后回调页面实体
///
/// - DB / service 调用在 tokio 工作线程执行（Send + 'static）
/// - 回调经弱引用回到 GPUI 主线程（页面被销毁则静默丢弃）
/// - `on_ok` 返回值忽略：调用方在闭包里自行 `cx.notify()`
///
/// 用法：
/// ```ignore
/// let svc = ProjectService::new(state.sea.clone());
/// spawn_db(cx, async move { svc.list(false, None).await }, |this, _cx, data| {
///     this.projects = data;
/// });
/// ```
pub fn spawn_db<V: 'static, T: Send + 'static>(
    cx: &mut Context<'_, V>,
    fut: impl std::future::Future<Output = vada_core::utils::error::CmdResult<T>> + Send + 'static,
    on_ok: impl FnOnce(&mut V, &mut Context<'_, V>, T) + 'static,
) {
    spawn_db_result(cx, fut, on_ok, |_, _, _| {});
}

/// [`spawn_db`] 的带错误回调版本（表单提交 / 需要提示失败原因的场景）
pub fn spawn_db_result<V: 'static, T: Send + 'static>(
    cx: &mut Context<'_, V>,
    fut: impl std::future::Future<Output = vada_core::utils::error::CmdResult<T>> + Send + 'static,
    on_ok: impl FnOnce(&mut V, &mut Context<'_, V>, T) + 'static,
    on_err: impl FnOnce(&mut V, &mut Context<'_, V>, String) + 'static,
) {
    let runtime = VadaApp::global(cx).state().runtime.clone();
    cx.spawn(async move |this, cx| {
        let handle = runtime.handle().spawn(fut);
        match handle.await {
            Ok(Ok(data)) => {
                let _ = this.update(cx, |v, cx| {
                    on_ok(v, cx, data);
                    cx.notify();
                });
            }
            Ok(Err(e)) => {
                tracing::warn!("[vada-gpui] DB 调用失败: {e}");
                let _ = this.update(cx, |v, cx| {
                    on_err(v, cx, e.to_string());
                    cx.notify();
                });
            }
            Err(join_err) => tracing::error!("[vada-gpui] 任务 join 失败: {join_err}"),
        }
    })
    .detach();
}
