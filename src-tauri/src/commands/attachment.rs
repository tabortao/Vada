//! 附件 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::attachment::{Attachment, AttachmentFilter, AttachmentUploadInput};
use crate::services::attachment_service::AttachmentService;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 上传附件（从 source_path 复制到项目子目录）
#[tauri::command]
pub async fn attachment_upload(
    state: State<'_, AppState>,
    input: AttachmentUploadInput,
) -> CmdResult<Attachment> {
    AttachmentService::new(state.sea.clone()).upload(input).await
}

/// 列出附件
#[tauri::command]
pub async fn attachment_list(
    state: State<'_, AppState>,
    filter: Option<AttachmentFilter>,
) -> CmdResult<Vec<Attachment>> {
    AttachmentService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 删除附件
#[tauri::command]
pub async fn attachment_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    AttachmentService::new(state.sea.clone()).delete(&id).await
}
