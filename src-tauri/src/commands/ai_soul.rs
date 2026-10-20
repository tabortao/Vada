//! v2.11.0：AI 灵魂三件套 IPC 命令
//!
//! - `ai_soul_read`   读取（kind: "soul" | "agents" | "user"）
//! - `ai_soul_write`  写回
//! - `ai_soul_reset`  重置为默认
//! - `ai_soul_open_in_editor`  用系统默认 Markdown 编辑器打开

use std::process::Command;
use tauri::State;

use vada_core::services::ai_soul_service::{AiSoulService, SoulKind};
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service<'a>(state: &'a State<'_, AppState>) -> AiSoulService {
    AiSoulService::new(state.data_dir.as_path())
}

/// 读取灵魂文件
#[tauri::command]
pub async fn ai_soul_read(state: State<'_, AppState>, kind: String) -> CmdResult<String> {
    let k = SoulKind::parse(&kind)?;
    service(&state).read(k).await
}

/// 写回灵魂文件（原子写：tmp + rename）
#[tauri::command]
pub async fn ai_soul_write(
    state: State<'_, AppState>,
    kind: String,
    content: String,
) -> CmdResult<()> {
    let k = SoulKind::parse(&kind)?;
    service(&state).write(k, &content).await
}

/// 重置为默认内容（同时返回新内容）
#[tauri::command]
pub async fn ai_soul_reset(state: State<'_, AppState>, kind: String) -> CmdResult<String> {
    let k = SoulKind::parse(&kind)?;
    service(&state).reset(k).await
}

/// 用系统默认 Markdown 编辑器打开文件
///
/// Windows：用 `start` 命令（关联到 .md 的应用，如 Typora / VSCode / Notepad）
/// Mac/Linux：留作 v2.12+（本次仅 Windows 优先）
#[tauri::command]
pub async fn ai_soul_open_in_editor(
    state: State<'_, AppState>,
    kind: String,
) -> CmdResult<()> {
    let k = SoulKind::parse(&kind)?;
    let path = service(&state).path_for(k);

    // 确保文件存在（不存在则 bootstrap）
    if !path.exists() {
        service(&state).bootstrap().await?;
    }

    #[cfg(target_os = "windows")]
    {
        // `start` 是 cmd 内置命令，需要通过 cmd.exe 调用
        // start "" "path" 让默认应用接管 .md
        Command::new("cmd")
            .args(["/C", "start", "", &path.to_string_lossy()])
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开文件失败: {e}")))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开文件失败: {e}")))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| vada_core::utils::error::AppError::Other(format!("打开文件失败: {e}")))?;
    }

    Ok(())
}

/// 列出灵魂三件套的元信息（用于 UI 展示：文件存在 / 修改时间 / 大小）
#[derive(serde::Serialize)]
pub struct SoulMeta {
    pub kind: String,
    pub file_name: String,
    pub path: String,
    pub exists: bool,
    pub size: i64,
    pub modified_at: Option<String>,
}

#[tauri::command]
pub async fn ai_soul_meta(state: State<'_, AppState>) -> CmdResult<Vec<SoulMeta>> {
    let svc = service(&state);
    let mut out = Vec::new();
    for k in [SoulKind::Soul, SoulKind::Agents, SoulKind::User] {
        let path = svc.path_for(k);
        let meta = tokio::fs::metadata(&path).await.ok();
        let (exists, size, modified_at) = match meta {
            Some(m) => {
                let modified = m.modified().ok().map(|t| {
                    let dt: chrono::DateTime<chrono::Local> = t.into();
                    dt.format("%Y-%m-%d %H:%M:%S").to_string()
                });
                (true, m.len() as i64, modified)
            }
            None => (false, 0, None),
        };
        out.push(SoulMeta {
            kind: k.as_str().to_string(),
            file_name: k.file_name().to_string(),
            path: path.to_string_lossy().to_string(),
            exists,
            size,
            modified_at,
        });
    }
    Ok(out)
}
