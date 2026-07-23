//! 备份 IPC 命令

use std::path::PathBuf;

use sea_orm::EntityTrait;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::backup::zipper::{
    create_backup, create_backup_to_path, extract_backup, list_backups, BackupInfo, BackupResult,
};
use crate::db::entities::project;
use crate::utils::error::{AppError, CmdResult};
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

/// T-3030 / v2.12.0：备份到用户指定的完整 zip 路径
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

    // 收集所有 active 项目的 folder_path
    let all_projects = project::Entity::find()
        .all(&*state.sea)
        .await
        .map_err(crate::utils::error::AppError::from)?;
    let folders: Vec<PathBuf> = all_projects
        .iter()
        .map(|p| PathBuf::from(&p.folder_path))
        .collect();

    let zip = PathBuf::from(&zip_path);
    if zip.as_os_str().is_empty() {
        return Err(AppError::Invalid("备份路径为空".into()));
    }
    if zip.extension().and_then(|s| s.to_str()).map(|s| s.to_ascii_lowercase())
        != Some("zip".to_string())
    {
        return Err(AppError::Invalid("备份文件必须以 .zip 结尾".into()));
    }

    create_backup_to_path(&data_dir, &folders, &zip)
}

/// 列出目标目录中的备份
#[tauri::command]
pub async fn backup_list(target_dir: String) -> CmdResult<Vec<BackupInfo>> {
    let target = PathBuf::from(&target_dir);
    list_backups(&target)
}

/// T-3030 / v2.12.0：数据恢复结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResponse {
    /// 解压出的文件总数
    pub extracted_files: usize,
    /// 耗时（毫秒）
    pub duration_ms: u64,
    /// 恢复后的目标目录（用于前端展示）
    pub target_dir: String,
}

/// T-3030 / v2.12.0：从备份 zip 恢复数据
///
/// ## 流程
/// 1. 校验 zip 存在 + 含 vada.db（由 [`extract_backup`] 内部校验）
/// 2. 解压到临时目录 `${data_dir}/.restore_tmp_<ts>/`
/// 3. 在 temp 中校验解压结果（必须含 vada.db）
/// 4. 原子替换 `${data_dir}/vada.db`（先删后 rename，跨平台安全）
/// 5. 合并 `${data_dir}/projects/`，**跳过同名文件**（保留用户在备份后新增的项目）
/// 6. 删除临时目录
/// 7. 返回 [`RestoreResponse`]（前端收到后调 `app_restart` 让 OS 释放文件锁）
///
/// ## 注意
/// - **不关闭 DB 连接**：r2d2 / sea-orm 连接由前端调 `app_restart()` 后由 OS 释放
/// - **不会失败回滚**：恢复是覆盖操作，成功即成功；失败时临时目录保留供排查
/// - **不会删除 data_dir 中其他文件**（如 ${data_dir}/avatars、${data_dir}/reports 等）
#[tauri::command]
pub async fn backup_restore(
    state: State<'_, AppState>,
    zip_path: String,
) -> CmdResult<RestoreResponse> {
    let data_dir = state.settings.data_dir().clone();
    let zip = PathBuf::from(&zip_path);

    // 1. 准备临时目录（避免与现有 ${data_dir}/.restore_tmp_xxx 冲突）
    let temp_dir = data_dir.join(format!(".restore_tmp_{}", now_iso_compact()));
    let result = extract_backup(&zip, &temp_dir)?;

    // 2. 校验解压结果（extract_backup 已校验根目录含 vada.db）
    let restored_db = temp_dir.join("vada.db");
    if !restored_db.exists() {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(AppError::Invalid(
            "备份解压后缺少 vada.db，可能不是合法 Vada 备份".into(),
        ));
    }

    // 3. 原子替换 vada.db（先删后 rename）
    let target_db = data_dir.join("vada.db");
    if target_db.exists() {
        std::fs::remove_file(&target_db)?;
    }
    // rename 在同盘上是原子的；若 temp 与 data_dir 不在同一盘上会失败 → 用 copy + delete
    if std::fs::rename(&restored_db, &target_db).is_err() {
        std::fs::copy(&restored_db, &target_db)?;
        let _ = std::fs::remove_file(&restored_db);
    }

    // 4. 合并 projects/（跳过同名文件）
    let temp_projects = temp_dir.join("projects");
    if temp_projects.is_dir() {
        let target_projects = data_dir.join("projects");
        std::fs::create_dir_all(&target_projects)?;
        copy_dir_all_skip_existing(&temp_projects, &target_projects)?;
    }

    // 5. 清理临时目录
    let _ = std::fs::remove_dir_all(&temp_dir);

    // 6. 记录日志
    tracing::info!(
        "backup_restore: 从 {} 恢复 {} 个文件，耗时 {} ms",
        zip_path,
        result.extracted_files,
        result.duration_ms
    );

    Ok(RestoreResponse {
        extracted_files: result.extracted_files,
        duration_ms: result.duration_ms,
        target_dir: data_dir.to_string_lossy().to_string(),
    })
}

/// 生成紧凑 ISO 时间戳（用于临时目录名）
///
/// 格式：`YYYYMMDDHHmmss`，例如 `20260723141620`
fn now_iso_compact() -> String {
    let now = time::OffsetDateTime::now_utc();
    let d = now.date();
    let t = now.time();
    format!(
        "{:04}{:02}{:02}{:02}{:02}{:02}",
        d.year(),
        d.month() as u8,
        d.day(),
        t.hour(),
        t.minute(),
        t.second()
    )
}

/// 递归复制 src → dst，跳过 dst 中已存在的文件 / 目录
///
/// 用于恢复时合并项目文件夹：备份中已存在的项目不会覆盖用户后续新增的内容
fn copy_dir_all_skip_existing(src: &PathBuf, dst: &PathBuf) -> std::io::Result<u64> {
    if !src.is_dir() {
        return Ok(0);
    }
    std::fs::create_dir_all(dst)?;
    let mut count: u64 = 0;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        // 跳过系统隐藏文件
        if name_str.starts_with('.')
            || name_str == "Thumbs.db"
            || name_str == "Desktop.ini"
        {
            continue;
        }
        let src_path = entry.path();
        let dst_path = dst.join(&name);

        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            std::fs::create_dir_all(&dst_path)?;
            count += copy_dir_all_skip_existing(&src_path, &dst_path)?;
        } else if file_type.is_file() {
            if !dst_path.exists() {
                std::fs::copy(&src_path, &dst_path)?;
                count += 1;
            }
            // 已存在的文件跳过（保留用户后续新增）
        }
    }
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;

    fn write_file(p: &PathBuf, content: &[u8]) {
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent).unwrap();
        }
        let mut f = std::fs::File::create(p).unwrap();
        f.write_all(content).unwrap();
        f.sync_all().unwrap();
    }

    /// T-3030：now_iso_compact 格式校验
    #[test]
    fn now_iso_compact_format() {
        let s = now_iso_compact();
        assert_eq!(s.len(), 14, "YYYYMMDDHHmmss 共 14 字符");
        assert!(s.chars().all(|c| c.is_ascii_digit()));
    }

    /// T-3030：copy_dir_all_skip_existing 跳过已存在
    #[test]
    fn copy_dir_all_skip_existing_preserves_dst() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        // 源中：1.txt=from_src, 2.txt=from_src
        write_file(&src.path().join("1.txt"), b"from_src");
        write_file(&src.path().join("2.txt"), b"from_src");

        // 目标中：1.txt=existing（不应被覆盖）
        write_file(&dst.path().join("1.txt"), b"existing");

        let count = copy_dir_all_skip_existing(
            &src.path().to_path_buf(),
            &dst.path().to_path_buf(),
        )
        .unwrap();
        assert_eq!(count, 1, "只复制 2.txt");
        assert_eq!(std::fs::read_to_string(dst.path().join("1.txt")).unwrap(), "existing");
        assert_eq!(std::fs::read_to_string(dst.path().join("2.txt")).unwrap(), "from_src");
    }

    /// T-3030：copy_dir_all_skip_existing 递归 + 跳过隐藏
    #[test]
    fn copy_dir_all_skip_existing_recursive() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        write_file(&src.path().join("a").join("b.txt"), b"b");
        write_file(&src.path().join("a").join(".hidden"), b"skip");
        write_file(&src.path().join(".DS_Store"), b"skip");

        let count = copy_dir_all_skip_existing(
            &src.path().to_path_buf(),
            &dst.path().to_path_buf(),
        )
        .unwrap();
        assert_eq!(count, 1);
        assert!(dst.path().join("a").join("b.txt").exists());
        assert!(!dst.path().join("a").join(".hidden").exists());
        assert!(!dst.path().join(".DS_Store").exists());
    }

    /// T-3030：copy_dir_all_skip_existing 源不存在
    #[test]
    fn copy_dir_all_skip_existing_handles_missing_src() {
        let tmp = tempdir().unwrap();
        let missing = tmp.path().join("nope");
        let dst = tmp.path().join("dst");
        let r = copy_dir_all_skip_existing(&missing, &dst);
        assert!(r.is_ok());
        assert_eq!(r.unwrap(), 0);
    }
}
