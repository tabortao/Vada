//! 报告 IPC 命令（M3-C 报告生成）

use tauri::State;

use crate::db::models::report::{
    Report, ReportAggregate, ReportAggregateInput, ReportAiInput, ReportContent, ReportFilter, ReportInput,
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

/// v2.5.6 (T-1039)：AI 真生成报告（区别于 `report_render` 模板占位符替换）
///
/// 工作流：
/// 1. 后端 `aggregate` 拉取周期真实数据
/// 2. 拼装 system prompt + user prompt（user_prompt 用前端传的；占位符用真实数据填充）
/// 3. 调 OpenAI 兼容 LLM 生成 Markdown
/// 4. 写盘 + 入库（按 period 幂等 upsert，与 `report_render` 同样行为）
///
/// 与 `report_render` 的关键区别：
/// - `render` 是机械的占位符替换（不调 LLM）
/// - `ai_generate` 真的会调 LLM（真正"AI 生成"）
///
/// 入参 `ReportAiInput.user_prompt` 来自「模板管理 → AI 提示词」Tab，用户可自定义。
/// AI 供应商（base_url / api_key / model）从 settings 表读取。
#[tauri::command]
pub async fn report_ai_generate(
    state: State<'_, AppState>,
    input: ReportAiInput,
) -> CmdResult<Report> {
    // 取 AI 供应商配置（base_url / api_key / model）
    let settings = state.settings.get().await?;
    let svc = ReportService::new(state.sea.clone(), state.data_dir.clone());
    svc.ai_generate(input, &settings).await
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
