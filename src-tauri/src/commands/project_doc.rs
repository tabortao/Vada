//! 项目文档 IPC 命令（SeaORM 异步，v2.29.0）
//!
//! - 层级页面 CRUD / 同级排序
//! - 乐观锁保存（版本冲突由前端按错误文案前缀「版本冲突」识别）
//! - 版本快照列表 / 详情 / 恢复
//! - 文档 ↔ 任务双向关联

use tauri::State;

use crate::db::models::project_doc::{
    DocTaskLink, ProjectDoc, ProjectDocCreateInput, ProjectDocReorderInput, ProjectDocSummary,
    ProjectDocUpdateInput, ProjectDocVersion, ProjectDocVersionDetail, TaskDocLink,
};
use crate::services::project_doc_service::ProjectDocService;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 列出项目下全部页面（不含正文）
#[tauri::command]
pub async fn project_doc_list(
    state: State<'_, AppState>,
    project_id: String,
) -> CmdResult<Vec<ProjectDocSummary>> {
    ProjectDocService::new(state.sea.clone())
        .list(&project_id)
        .await
}

/// 按 ID 查询页面（含 Markdown 正文）
#[tauri::command]
pub async fn project_doc_get(state: State<'_, AppState>, id: String) -> CmdResult<ProjectDoc> {
    ProjectDocService::new(state.sea.clone()).get(&id).await
}

/// 新建页面
#[tauri::command]
pub async fn project_doc_create(
    state: State<'_, AppState>,
    input: ProjectDocCreateInput,
) -> CmdResult<ProjectDoc> {
    ProjectDocService::new(state.sea.clone())
        .create(input)
        .await
}

/// 保存页面（自动保存 / 手动保存共用）
#[tauri::command]
pub async fn project_doc_update(
    state: State<'_, AppState>,
    id: String,
    input: ProjectDocUpdateInput,
) -> CmdResult<ProjectDoc> {
    ProjectDocService::new(state.sea.clone())
        .update(&id, input)
        .await
}

/// 删除页面（子页面随外键级联删除）
#[tauri::command]
pub async fn project_doc_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ProjectDocService::new(state.sea.clone()).delete(&id).await
}

/// 同级重排
#[tauri::command]
pub async fn project_doc_reorder(
    state: State<'_, AppState>,
    input: ProjectDocReorderInput,
) -> CmdResult<()> {
    ProjectDocService::new(state.sea.clone())
        .reorder(input)
        .await
}

/// 版本快照列表
#[tauri::command]
pub async fn project_doc_version_list(
    state: State<'_, AppState>,
    doc_id: String,
) -> CmdResult<Vec<ProjectDocVersion>> {
    ProjectDocService::new(state.sea.clone())
        .versions(&doc_id)
        .await
}

/// 版本快照详情
#[tauri::command]
pub async fn project_doc_version_get(
    state: State<'_, AppState>,
    version_id: String,
) -> CmdResult<ProjectDocVersionDetail> {
    ProjectDocService::new(state.sea.clone())
        .version_get(&version_id)
        .await
}

/// 恢复历史版本
#[tauri::command]
pub async fn project_doc_version_restore(
    state: State<'_, AppState>,
    version_id: String,
    base_version: i64,
) -> CmdResult<ProjectDoc> {
    ProjectDocService::new(state.sea.clone())
        .version_restore(&version_id, base_version)
        .await
}

/// 关联任务
#[tauri::command]
pub async fn project_doc_link_task(
    state: State<'_, AppState>,
    doc_id: String,
    task_id: String,
) -> CmdResult<()> {
    ProjectDocService::new(state.sea.clone())
        .link_task(&doc_id, &task_id)
        .await
}

/// 取消任务关联
#[tauri::command]
pub async fn project_doc_unlink_task(
    state: State<'_, AppState>,
    doc_id: String,
    task_id: String,
) -> CmdResult<()> {
    ProjectDocService::new(state.sea.clone())
        .unlink_task(&doc_id, &task_id)
        .await
}

/// 文档关联的任务（文档侧「正在推进的工作」）
#[tauri::command]
pub async fn project_doc_tasks(
    state: State<'_, AppState>,
    doc_id: String,
) -> CmdResult<Vec<DocTaskLink>> {
    ProjectDocService::new(state.sea.clone())
        .doc_tasks(&doc_id)
        .await
}

/// 任务关联的文档（任务详情面板用）
#[tauri::command]
pub async fn task_doc_links(
    state: State<'_, AppState>,
    task_id: String,
) -> CmdResult<Vec<TaskDocLink>> {
    ProjectDocService::new(state.sea.clone())
        .task_docs(&task_id)
        .await
}
