//! v2.9.0：API 状态（axum State 适配）
//!
//! 把项目的 [AppState](crate::AppState) 简化后注入到 axum Router。
//! 仅携带 HTTP handler 真正用到的字段（db pool / settings service / data_dir / app handle）。
//!
//! v2.9.1：新增 `app: AppHandle`，让 API 写操作可以 emit Tauri 事件
//! 触发前端自动刷新（详见 [crate::AppState::app]）。
//!
//! v2.13.0：新增 `mcp_config: Arc<McpConfig>`，
//! 控制 `/mcp` 子路由的 CORS 行为（与 RESTful API 共用端口 1421 + 共享 Token）。
//! 鉴权层由 [crate::api::auth::auth_middleware] 统一处理，RESTful 与 MCP 共用一份 Token。
//!
//! **为何不用 RwLock**：MCP 配置在每次重启 API 时整体替换
//! （[crate::commands::settings::api_server_restart] 会重新构造 ApiState），
//! 所以直接 `Arc<McpConfig>` 不可变共享即可，无需读写锁。

use std::path::PathBuf;
use std::sync::Arc;

use sea_orm::DatabaseConnection;
use tauri::AppHandle;

use crate::db::models::settings::McpConfig;
use crate::db::DbPool;
use crate::services::settings_service::SettingsService;

/// axum 路由共享状态（每个 handler 通过 `State<ApiState>` 注入）
#[derive(Clone)]
pub struct ApiState {
    /// 旧 rusqlite 连接池（settings / 未迁移表）
    pub db: Arc<DbPool>,
    /// SeaORM 异步连接（projects / tasks / tags 等已迁移表）
    pub sea: Arc<DatabaseConnection>,
    /// 设置服务（用于动态读 ApiConfig.tokens，鉴权时实时校验）
    pub settings: Arc<SettingsService>,
    /// 数据目录（项目创建时计算 folder_path 用）
    pub data_dir: PathBuf,
    /// v2.9.1：Tauri AppHandle，用于在 API 写操作后 emit 事件
    /// （如 `task:updated`）让主窗口自动 invalidate TanStack Query。
    /// 必须 clone 到 ApiState 而不是直接持引用，因为 axum handler 在独立 tokio task 中运行。
    pub app: AppHandle,
    /// T-3033 / v2.13.0：MCP 端点配置（控制 `/mcp` 子路由 CORS）。
    /// 不可变共享：每次 API 重启时整个 ApiState 重建，从而整体替换。
    pub mcp_config: Arc<McpConfig>,
}

impl ApiState {
    /// 从 [AppState](crate::AppState) 构造
    pub fn from_app_state(
        db: Arc<DbPool>,
        sea: Arc<DatabaseConnection>,
        settings: Arc<SettingsService>,
        data_dir: PathBuf,
        app: AppHandle,
    ) -> Self {
        // v2.13.0：MCP 配置初始化为禁用；由 [crate::commands::settings::api_server_restart]
        // 启动后写入最新的 settings.mcp。
        Self {
            db,
            sea,
            settings,
            data_dir,
            app,
            mcp_config: Arc::new(McpConfig {
                enabled: false,
                cors_enabled: true,
                cors_origins: vec!["*".to_string()],
            }),
        }
    }
}
