//! 报告 IPC 命令（M3-C 报告生成）

use tauri::State;

use crate::db::models::report::{
    Report, ReportFilter, ReportInput, ReportRenderInput, ReportStats, ReportUpdateInput,
};
use crate::services::report_service::ReportService;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 创建报告
#[tauri::command]
pub async fn report_create(
    state: State<'_, AppState>,
    input: ReportInput,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone()).create(input).await
}

/// 按 ID 查询
#[tauri::command]
pub async fn report_get(state: State<'_, AppState>, id: String) -> CmdResult<Report> {
    ReportService::new(state.sea.clone()).get(&id).await
}

/// 列表（按 type / project / since / until / status / limit 过滤）
#[tauri::command]
pub async fn report_list(
    state: State<'_, AppState>,
    filter: Option<ReportFilter>,
) -> CmdResult<Vec<Report>> {
    ReportService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 更新（按 ID）
#[tauri::command]
pub async fn report_update(
    state: State<'_, AppState>,
    id: String,
    input: ReportUpdateInput,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone()).update(&id, input).await
}

/// 删除
#[tauri::command]
pub async fn report_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ReportService::new(state.sea.clone()).delete(&id).await
}

/// 渲染模板 + 入库（按 period 幂等）
#[tauri::command]
pub async fn report_render(
    state: State<'_, AppState>,
    input: ReportRenderInput,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone()).render(input).await
}

/// 标记 AI 已润色
#[tauri::command]
pub async fn report_mark_polished(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone())
        .mark_polished(&id)
        .await
}

/// 统计
#[tauri::command]
pub async fn report_stats(state: State<'_, AppState>) -> CmdResult<ReportStats> {
    ReportService::new(state.sea.clone()).stats().await
}

/// 列出可用占位符（前端编辑器面板用）
#[tauri::command]
pub fn report_placeholders_list() -> CmdResult<Vec<crate::ai::placeholders::Placeholder>> {
    Ok(crate::ai::placeholders::available_placeholders())
}
