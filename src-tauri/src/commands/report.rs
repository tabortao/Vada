//! 报告 IPC 命令（M3-C 报告生成）

use tauri::State;

use crate::db::models::report::{
    Report, ReportAggregate, ReportAggregateInput, ReportContent, ReportFilter, ReportInput,
    ReportRenderInput, ReportStats, ReportUpdateInput, ReportVersion,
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
    ReportService::new(state.sea.clone(), state.data_dir.clone()).create(input).await
}

/// 按 ID 查询
#[tauri::command]
pub async fn report_get(state: State<'_, AppState>, id: String) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone()).get(&id).await
}

/// 列表（按 type / project / since / until / status / limit 过滤）
#[tauri::command]
pub async fn report_list(
    state: State<'_, AppState>,
    filter: Option<ReportFilter>,
) -> CmdResult<Vec<Report>> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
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
    ReportService::new(state.sea.clone(), state.data_dir.clone()).update(&id, input).await
}

/// 删除
#[tauri::command]
pub async fn report_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ReportService::new(state.sea.clone(), state.data_dir.clone()).delete(&id).await
}

/// 渲染模板 + 入库（按 period 幂等）
#[tauri::command]
pub async fn report_render(
    state: State<'_, AppState>,
    input: ReportRenderInput,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone()).render(input).await
}

/// 标记 AI 已润色
#[tauri::command]
pub async fn report_mark_polished(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .mark_polished(&id)
        .await
}

/// 统计
#[tauri::command]
pub async fn report_stats(state: State<'_, AppState>) -> CmdResult<ReportStats> {
    ReportService::new(state.sea.clone(), state.data_dir.clone()).stats().await
}

/// 列出可用占位符（前端编辑器面板用）
#[tauri::command]
pub fn report_placeholders_list() -> CmdResult<Vec<crate::ai::placeholders::Placeholder>> {
    Ok(crate::ai::placeholders::available_placeholders())
}

/// 按周期自动汇总数据（T-1027 / v2.4.0）
///
/// 拉取任务 / 专注 / 能量 / 项目 / 收款数据，按周期聚合返回 `ReportAggregate`。
/// 前端 `aggregateToValues` 负责把 Vec 字段序列化为 Markdown 字符串后喂给模板。
#[tauri::command]
pub async fn report_aggregate(
    state: State<'_, AppState>,
    input: ReportAggregateInput,
) -> CmdResult<ReportAggregate> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .aggregate(
            input.project_id.as_deref(),
            &input.report_type,
            &input.period_start,
            &input.period_end,
        )
        .await
}

// =============================================================================
// T-1028 报告内容管理（v2.5.0：内容迁出 SQLite 到磁盘 .md 文件）
// =============================================================================

/// 读取报告内容（从 .md 文件读全文）
#[tauri::command]
pub async fn report_get_content(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<ReportContent> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .get_content(&id)
        .await
}

/// 更新报告内容（写 .md 文件 + 留版本快照）
#[tauri::command]
pub async fn report_update_content(
    state: State<'_, AppState>,
    id: String,
    content_md: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .update_content(&id, &content_md)
        .await
}

/// 列出版本历史（DESC）
#[tauri::command]
pub async fn report_versions_list(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Vec<ReportVersion>> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .list_versions(&id)
        .await
}

/// 恢复指定版本
#[tauri::command]
pub async fn report_restore_version(
    state: State<'_, AppState>,
    id: String,
    version_id: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .restore_version(&id, &version_id)
        .await
}
