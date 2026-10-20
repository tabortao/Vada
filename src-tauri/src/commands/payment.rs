//! 收款节点 IPC 命令（SeaORM 异步）

use tauri::State;

use vada_core::db::models::payment_node::{
    OverduePayments, PaymentFilter, PaymentNode, PaymentNodeInput, PaymentReceiveInput,
    PaymentSummary,
};
use vada_core::services::payment_service::PaymentService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 创建收款节点
#[tauri::command]
pub async fn payment_create(
    state: State<'_, AppState>,
    input: PaymentNodeInput,
) -> CmdResult<PaymentNode> {
    PaymentService::new(state.sea.clone()).create(input).await
}

/// 更新收款节点
#[tauri::command]
pub async fn payment_update(
    state: State<'_, AppState>,
    id: String,
    input: PaymentNodeInput,
) -> CmdResult<PaymentNode> {
    PaymentService::new(state.sea.clone()).update(&id, input).await
}

/// 标记已收
#[tauri::command]
pub async fn payment_mark_received(
    state: State<'_, AppState>,
    input: PaymentReceiveInput,
) -> CmdResult<PaymentNode> {
    PaymentService::new(state.sea.clone()).mark_received(input).await
}

/// 删除节点
#[tauri::command]
pub async fn payment_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    PaymentService::new(state.sea.clone()).delete(&id).await
}

/// 列出节点
#[tauri::command]
pub async fn payment_list(
    state: State<'_, AppState>,
    filter: Option<PaymentFilter>,
) -> CmdResult<Vec<PaymentNode>> {
    PaymentService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 收款汇总
#[tauri::command]
pub async fn payment_summary(
    state: State<'_, AppState>,
    project_id: String,
) -> CmdResult<PaymentSummary> {
    PaymentService::new(state.sea.clone()).summary(&project_id).await
}

/// 跨项目逾期收款提醒（Dashboard 用）
#[tauri::command]
pub async fn payment_overdue(
    state: State<'_, AppState>,
    limit: Option<i32>,
) -> CmdResult<OverduePayments> {
    PaymentService::new(state.sea.clone())
        .overdue(limit.unwrap_or(10))
        .await
}
