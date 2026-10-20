//! v2.11.0 T-3004：AI 技能 IPC 命令
//!
//! - `ai_skill_list`           列出所有技能
//! - `ai_skill_list_enabled`   只列出启用的
//! - `ai_skill_list_triggers`  列出 trigger 列表（前端 "/" 触发下拉）
//! - `ai_skill_find`           按 trigger 查找
//! - `ai_skill_read`           读完整内容
//! - `ai_skill_write`          创建 / 覆盖
//! - `ai_skill_set_enabled`    启用 / 禁用
//! - `ai_skill_delete`         删除
//! - `ai_skill_open_dir`       用资源管理器打开技能目录
//! - `ai_skill_meta`           系统元信息（目录路径 / 技能总数）

use tauri::State;

use vada_core::services::ai_skill_service::{AiSkillService, SkillContent, SkillMeta, SkillTrigger};
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service<'a>(state: &'a State<'_, AppState>) -> AiSkillService {
    AiSkillService::new(state.data_dir.as_path())
}

#[tauri::command]
pub async fn ai_skill_list(state: State<'_, AppState>) -> CmdResult<Vec<SkillMeta>> {
    service(&state).list().await
}

#[tauri::command]
pub async fn ai_skill_list_enabled(state: State<'_, AppState>) -> CmdResult<Vec<SkillMeta>> {
    service(&state).list_enabled().await
}

#[tauri::command]
pub async fn ai_skill_list_triggers(state: State<'_, AppState>) -> CmdResult<Vec<SkillTrigger>> {
    service(&state).list_triggers().await
}

#[tauri::command]
pub async fn ai_skill_find(
    state: State<'_, AppState>,
    trigger: String,
) -> CmdResult<Option<SkillContent>> {
    service(&state).find_by_trigger(&trigger).await
}

#[tauri::command]
pub async fn ai_skill_read(state: State<'_, AppState>, id: String) -> CmdResult<SkillContent> {
    service(&state).read(&id).await
}

#[tauri::command]
pub async fn ai_skill_write(
    state: State<'_, AppState>,
    id: String,
    content: String,
) -> CmdResult<()> {
    service(&state).write(&id, &content).await
}

#[tauri::command]
pub async fn ai_skill_set_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> CmdResult<SkillMeta> {
    service(&state).set_enabled(&id, enabled).await
}

#[tauri::command]
pub async fn ai_skill_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn ai_skill_open_dir(state: State<'_, AppState>) -> CmdResult<()> {
    use std::process::Command;
    let svc = service(&state);
    let path = svc.skills_dir();
    // 确保目录存在
    tokio::fs::create_dir_all(path).await?;
    let path_str = path.to_string_lossy().to_string();

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&path_str)
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开目录失败: {e}")))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&path_str)
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开目录失败: {e}")))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&path_str)
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开目录失败: {e}")))?;
    }

    Ok(())
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSkillMeta {
    pub skills_dir: String,
    pub total_count: i64,
    pub enabled_count: i64,
}

#[tauri::command]
pub async fn ai_skill_meta(state: State<'_, AppState>) -> CmdResult<AiSkillMeta> {
    let svc = service(&state);
    let all = svc.list().await?;
    let total = all.len() as i64;
    let enabled_count = all.iter().filter(|s| s.enabled).count() as i64;
    Ok(AiSkillMeta {
        skills_dir: svc.skills_dir().to_string_lossy().to_string(),
        total_count: total,
        enabled_count,
    })
}
