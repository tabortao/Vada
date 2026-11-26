//! 备份 IPC 命令
//!
//! T-3031 / v2.12.1：备份整个 `data_dir`（不再单独收集项目文件夹）
//! T-3032 / v2.12.2：恢复改用分阶段（避免 Windows 上 SQLite 文件锁冲突）

use std::path::PathBuf;

use tauri::State;

use crate::backup::restore::{prepare_restore, RestoreResult};
use crate::backup::zipper::{
    create_backup, create_backup_to_path, list_backups, BackupInfo, BackupResult,
};
use crate::db::models::settings::BackupHistoryEntry;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::now_iso;
use crate::AppState;

/// 一键备份（手动指定目标目录）
///
/// T-3031 / v2.12.1：备份整个 `data_dir`，不再需要 `project_folders`。
///
/// - `data_dir`：Vada 数据目录（默认从 settings 取，亦可由前端传入自定义）
/// - `target_dir`：ZIP 输出目录
#[tauri::command]
pub async fn backup_create(
    state: State<'_, AppState>,
    target_dir: String,
) -> CmdResult<BackupResult> {
    let data_dir = state.settings.data_dir().clone();
    let now = time::OffsetDateTime::now_utc();
    let target = PathBuf::from(&target_dir);
    // v2.30.8：ZIP 打包是同步 IO/CPU，放到阻塞线程池，避免占用 Tokio worker
    tauri::async_runtime::spawn_blocking(move || create_backup(&data_dir, &target, &now))
        .await
        .map_err(|e| AppError::Other(format!("备份任务执行失败: {e}")))?
}

/// T-3030 / v2.12.0：备份到用户指定的完整 zip 路径
///
/// T-3031 / v2.12.1：备份整个 `data_dir`，不再需要 `project_folders`。
/// 备份成功后写入 `last_backups` 历史记录。
///
/// - `zip_path`：完整 ZIP 文件绝对路径（由前端 `@tauri-apps/plugin-dialog::save()` 拿到）
/// - 不生成时间戳文件名，直接使用传入的路径
/// - 父目录不存在则自动创建
#[tauri::command]
pub async fn backup_create_to_path(
    state: State<'_, AppState>,
    zip_path: String,
) -> CmdResult<BackupResult> {
    let data_dir = state.settings.data_dir().clone();
    let zip = PathBuf::from(&zip_path);
    if zip.as_os_str().is_empty() {
        return Err(AppError::Invalid("备份路径为空".into()));
    }
    if zip.extension().and_then(|s| s.to_str()).map(|s| s.to_ascii_lowercase())
        != Some("zip".to_string())
    {
        return Err(AppError::Invalid("备份文件必须以 .zip 结尾".into()));
    }

    // v2.30.8：ZIP 打包放到阻塞线程池（同步 IO/CPU，避免阻塞 Tokio worker）
    let zip_for_task = zip.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        create_backup_to_path(&data_dir, &zip_for_task)
    })
    .await
    .map_err(|e| AppError::Other(format!("备份任务执行失败: {e}")))??;

    // T-3031 / v2.12.1：写入最近备份历史
    let file_name = zip
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "backup.zip".to_string());
    let entry = BackupHistoryEntry {
        path: result.zip_path.clone(),
        file_name,
        size_bytes: result.total_bytes,
        created_at: now_iso(),
        total_files: result.total_files,
    };
    // 失败仅记录日志，不影响备份本身的成功返回
    if let Err(e) = state.settings.record_backup_history(entry).await {
        tracing::warn!("备份历史写入失败: {e}");
    }

    Ok(result)
}

/// 列出目标目录中的备份
#[tauri::command]
pub async fn backup_list(target_dir: String) -> CmdResult<Vec<BackupInfo>> {
    let target = PathBuf::from(&target_dir);
    list_backups(&target)
}

/// T-3031 / v2.12.1：获取最近备份历史（从 settings.last_backups 读取）
#[tauri::command]
pub async fn backup_history(
    state: State<'_, AppState>,
) -> CmdResult<Vec<BackupHistoryEntry>> {
    let s = state.settings.get().await?;
    Ok(s.last_backups)
}

/// T-3031 / v2.12.1：清空最近备份历史
#[tauri::command]
pub async fn backup_history_clear(state: State<'_, AppState>) -> CmdResult<()> {
    state.settings.clear_backup_history().await?;
    Ok(())
}

/// T-3032 / v2.12.2：从备份 zip 恢复数据（分阶段，避免 SQLite 文件锁冲突）
///
/// ## 背景
/// v2.12.0 / v2.12.1 旧版在应用运行中直接替换 `vada.db`，被 SQLite 文件锁阻塞
/// → Windows 上 `os error 32` (ERROR_SHARING_VIOLATION)「另一个程序正在使用此文件」。
///
/// ## 新流程（分阶段）
/// **阶段 1（本命令）**
/// 1. 校验 `.restore_pending` 标记不存在（拒绝并发恢复）
/// 2. 校验 zip 存在 + 含 vada.db（由 [`extract_backup`] 内部校验）
/// 3. 解压到临时目录 `${data_dir}/.restore_tmp_<ts>/`
/// 4. 校验 temp 含 vada.db
/// 5. 写标记文件 `${data_dir}/.restore_pending`
/// 6. 关闭 sea-orm 连接（释放部分文件锁）
/// 7. 返回 [`RestoreResult`]（前端收到后调 `app_restart`）
///
/// **阶段 2（应用重启后由 `backup::restore::apply_pending_restore` 在 setup 开头执行）**
/// - 此时 SQLite 还未打开（init_pool 之前），文件锁不存在
/// - 原子替换 vada.db + 合并子目录 + 清理临时目录和标记
///
/// ## 注意
/// - **不关闭 r2d2 连接池**：避免影响其他 IPC 命令
/// - 阶段 1 后必须由前端调 `app_restart()` 触发应用重启，否则不会完成替换
/// - 失败处理：保留 temp_dir + .restore_pending，下次启动重试
#[tauri::command]
pub async fn backup_restore(
    state: State<'_, AppState>,
    zip_path: String,
) -> CmdResult<RestoreResult> {
    let data_dir = state.settings.data_dir().clone();
    let zip = PathBuf::from(&zip_path);

    // 阶段 1：解压 + 写标记（不再直接替换 vada.db）
    // v2.30.8：解压是同步 IO，放到阻塞线程池
    let zip_for_task = zip.clone();
    let data_dir_for_task = data_dir.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        prepare_restore(&zip_for_task, &data_dir_for_task)
    })
    .await
    .map_err(|e| AppError::Other(format!("恢复任务执行失败: {e}")))??;

    // 关闭 sea-orm 连接（释放部分文件锁）
    // r2d2 连接池不关闭，避免影响其他 IPC 命令
    // 应用重启时 setup 会重新初始化所有连接
    // - state.sea 是 Arc<DatabaseConnection>，close() 消耗 self
    // - 借助 `(*state.sea).clone()` 拿到 owned DatabaseConnection
    //   （SeaORM 内部为 Arc<DatabaseConnectionCore>，clone 共享底层，仅多一个 Arc 引用）
    let _ = (*state.sea).clone().close().await;

    tracing::info!(
        "backup_restore: 阶段 1 完成，从 {} 恢复 {} 个文件，耗时 {} ms；等待应用重启完成阶段 2",
        zip_path,
        result.extracted_files,
        result.duration_ms
    );

    Ok(result)
}

#[cfg(test)]
mod tests {
    // T-3032 / v2.12.2：恢复流程已迁移到 `backup::restore` 模块
    // - prepare_restore 测试见 [backup::restore::tests](file:///d:/Code/Rust/Vada/src-tauri/src/backup/restore.rs)
    // - copy_dir_all_skip_existing 测试见 [utils::fs::tests](file:///d:/Code/Rust/Vada/src-tauri/src/utils/fs.rs)
}
