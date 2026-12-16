//! 附件 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::attachment::{
    Attachment, AttachmentBytesInput, AttachmentFilter, AttachmentUploadInput,
};
use crate::services::attachment_service::AttachmentService;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 上传附件（从 source_path 复制到项目子目录）
#[tauri::command]
pub async fn attachment_upload(
    state: State<'_, AppState>,
    input: AttachmentUploadInput,
) -> CmdResult<Attachment> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone()).upload(input).await
}

/// 上传二进制附件（v2.36.0：剪贴板粘贴图片）
///
/// 前端把图片读成字节数组传入；后端按 `image_<时间戳>.<ext>` 命名落盘，
/// 避免多次粘贴同名截图互相覆盖。
#[tauri::command]
pub async fn attachment_upload_bytes(
    state: State<'_, AppState>,
    input: AttachmentBytesInput,
) -> CmdResult<Attachment> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone())
        .upload_bytes(input)
        .await
}

/// 列出附件
#[tauri::command]
pub async fn attachment_list(
    state: State<'_, AppState>,
    filter: Option<AttachmentFilter>,
) -> CmdResult<Vec<Attachment>> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 删除附件
#[tauri::command]
pub async fn attachment_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone()).delete(&id).await
}

/// 取附件的绝对路径（用于双击调用系统默认工具打开）
///
/// 返回 `absolute_path` 字符串，前端用 `@tauri-apps/plugin-shell` 的 `open()` 打开。
#[tauri::command]
pub async fn attachment_open(state: State<'_, AppState>, id: String) -> CmdResult<String> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone()).open_path(&id).await
}

/// 重命名附件（v1.8.0）
///
/// 更新 DB.file_name + 物理文件名。新名称不能包含路径分隔符。
#[tauri::command]
pub async fn attachment_rename(
    state: State<'_, AppState>,
    id: String,
    new_name: String,
) -> CmdResult<Attachment> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone())
        .rename(&id, &new_name)
        .await
}

/// 在系统文件管理器中打开附件所在文件夹并选中文件（v2.2.8）。
///
/// 前端在附件列表点击「打开所在位置」按钮时调用。
#[tauri::command]
pub async fn attachment_open_location(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    AttachmentService::new(state.sea.clone(), state.data_dir.clone()).reveal(&id).await
}
