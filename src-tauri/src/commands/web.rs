//! v2.35.1：桌面设置页 —— Web 端访问配置
//!
//! - 查询：监听开关 / 端口 / 可访问地址 / 是否已设置口令
//! - 切换：允许局域网访问（`0.0.0.0:1422`）↔ 仅本机（`127.0.0.1:1422`），即时重启 Web 服务
//! - 重置：设置新的管理口令，并重启 Web 服务使旧会话全部失效
//!
//! 任何一次修改都写入 `Settings.web`，应用重启后按配置恢复监听地址。

use serde::Serialize;
use tauri::State;

use crate::api::ApiState;
use crate::api::web;
use crate::utils::error::{AppError, CmdResult};
use crate::AppState;

/// 设置页展示用的 Web 访问信息
#[derive(Debug, Serialize)]
pub struct WebConfigInfo {
    /// 是否允许局域网访问
    pub lan_enabled: bool,
    /// 固定端口（1422）
    pub port: u16,
    /// 是否已设置管理口令
    pub password_set: bool,
    /// 可访问地址（本机；开启局域网后追加 `http://<局域网 IP>:1422`）
    pub urls: Vec<String>,
    /// 当前主网卡 IPv4（取不到时为 None）
    pub lan_ip: Option<String>,
}

async fn config_info(state: &AppState) -> CmdResult<WebConfigInfo> {
    let settings = state.settings.get().await?;
    let password_set = web::auth::password_is_set(state.sea.as_ref())
        .await
        .map_err(|e| AppError::Other(e.message_str().to_string()))?;
    Ok(WebConfigInfo {
        lan_enabled: settings.web.lan_enabled,
        port: web::WEB_PORT,
        password_set,
        urls: web::web_urls(settings.web.lan_enabled),
        lan_ip: web::lan_ipv4().map(|ip| ip.to_string()),
    })
}

/// 停止旧实例并按 `lan_enabled` 重新监听
async fn restart_web(state: &AppState, lan_enabled: bool) -> CmdResult<()> {
    let api_state = ApiState::from_app_state(
        state.db.clone(),
        state.sea.clone(),
        state.settings.clone(),
        state.data_dir.clone(),
        state.app.clone(),
    );

    let mut guard = state.web_server.lock().await;
    if let Some(server) = guard.as_mut() {
        server.stop().await;
    }
    *guard = None;

    match web::WebServer::start(api_state, state.web_events.clone(), lan_enabled).await {
        Ok(server) => {
            *guard = Some(server);
            tracing::info!(
                "Web 端已重启（{}）",
                web::bind_addr(lan_enabled)
            );
            Ok(())
        }
        Err(e) => {
            tracing::warn!("Web 端重启失败: {e}");
            Err(e)
        }
    }
}

/// 读取 Web 访问配置
#[tauri::command]
pub async fn web_config_get(state: State<'_, AppState>) -> CmdResult<WebConfigInfo> {
    config_info(&state).await
}

/// 设置是否允许局域网访问（立即生效，无需重启应用）
#[tauri::command]
pub async fn web_config_set(
    state: State<'_, AppState>,
    lan_enabled: bool,
) -> CmdResult<WebConfigInfo> {
    let mut settings = state.settings.get().await?;
    if settings.web.lan_enabled != lan_enabled {
        settings.web.lan_enabled = lan_enabled;
        state.settings.update(settings).await?;

        if let Err(e) = restart_web(&state, lan_enabled).await {
            // 监听失败时回滚配置，避免下次启动继续失败
            if let Ok(mut revert) = state.settings.get().await {
                revert.web.lan_enabled = !lan_enabled;
                let _ = state.settings.update(revert).await;
            }
            return Err(e);
        }
    }
    config_info(&state).await
}

/// 重置管理口令（至少 8 位）；成功后旧 Web 会话全部失效
#[tauri::command]
pub async fn web_password_set(
    state: State<'_, AppState>,
    password: String,
) -> CmdResult<WebConfigInfo> {
    let len = password.chars().count();
    if len < 8 {
        return Err(AppError::Invalid("管理口令至少 8 位".into()));
    }
    if len > 128 {
        return Err(AppError::Invalid("管理口令最多 128 位".into()));
    }

    web::auth::reset_password(state.sea.as_ref(), &password)
        .await
        .map_err(|e| AppError::Other(e.message_str().to_string()))?;

    let settings = state.settings.get().await?;
    restart_web(&state, settings.web.lan_enabled).await?;
    config_info(&state).await
}
