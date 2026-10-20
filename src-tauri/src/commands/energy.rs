//! 能量记录 IPC 命令（SeaORM 异步）

use tauri::State;

use vada_core::db::models::energy_record::{
    EnergyFilter, EnergyRecord, EnergyRecordInput, EnergyStats,
};
use vada_core::services::energy_service::EnergyService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 创建能量记录
#[tauri::command]
pub async fn energy_create(
    state: State<'_, AppState>,
    input: EnergyRecordInput,
) -> CmdResult<EnergyRecord> {
    EnergyService::new(state.sea.clone()).create(input).await
}

/// 删除能量记录
#[tauri::command]
pub async fn energy_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    EnergyService::new(state.sea.clone()).delete(&id).await
}

/// 列出能量记录
#[tauri::command]
pub async fn energy_list(
    state: State<'_, AppState>,
    filter: Option<EnergyFilter>,
) -> CmdResult<Vec<EnergyRecord>> {
    EnergyService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 能量统计（今日 / 本周 + 最近一条）
#[tauri::command]
pub async fn energy_stats(state: State<'_, AppState>) -> CmdResult<EnergyStats> {
    EnergyService::new(state.sea.clone()).stats().await
}
