//! v2.9.0：API 状态（axum State 适配）
//!
//! 把项目的 [AppState](crate::AppState) 简化后注入到 axum Router。
//! 仅携带 HTTP handler 真正用到的字段（db pool / settings service / data_dir / app handle）。
//!
//! v2.9.1：新增 `app: AppHandle`，让 API 写操作可以 emit Tauri 事件
//! 触发前端自动刷新（详见 [crate::AppState::app]）。

use std::path::PathBuf;
use std::sync::Arc;

use sea_orm::DatabaseConnection;
use tauri::AppHandle;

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
        Self {
            db,
            sea,
            settings,
            data_dir,
            app,
        }
    }
}
