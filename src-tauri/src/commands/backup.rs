//! 备份 IPC 命令

use std::path::PathBuf;

use sea_orm::EntityTrait;
use tauri::State;

use crate::backup::zipper::{create_backup, list_backups, BackupInfo, BackupResult};
use crate::db::entities::project;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 一键备份（手动指定目标目录）
///
/// - `data_dir`：Vada 数据目录（默认从 settings 取，亦可由前端传入自定义）
/// - `target_dir`：ZIP 输出目录
#[tauri::command]
pub async fn backup_create(
    state: State<'_, AppState>,
    target_dir: String,
) -> CmdResult<BackupResult> {
    let data_dir = state.settings.data_dir().clone();

    // 收集所有 active 项目的 folder_path
    let all_projects = project::Entity::find()
        .all(&*state.sea)
        .await
        .map_err(crate::utils::error::AppError::from)?;
    let folders: Vec<PathBuf> = all_projects
        .iter()
        .map(|p| PathBuf::from(&p.folder_path))
        .collect();

    let now = time::OffsetDateTime::now_utc();
    let target = PathBuf::from(&target_dir);
    create_backup(&data_dir, &folders, &target, &now)
}

/// 列出目标目录中的备份
#[tauri::command]
pub async fn backup_list(target_dir: String) -> CmdResult<Vec<BackupInfo>> {
    let target = PathBuf::from(&target_dir);
    list_backups(&target)
}
