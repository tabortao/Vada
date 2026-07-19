//! 设置 IPC 命令（SeaORM 异步）
//!
//! v2.8.0 新增：
//! - `avatar_upload` / `avatar_clear`：用户头像管理
//!   - 头像文件存放在 `${data_dir}/avatars/avatar.png`
//!   - 路径写入 `settings.avatar_path`，前端用 `convertFileSrc()` 读取
//!   - 支持 PNG / JPG / WebP，最大 5MB

use std::path::{Path, PathBuf};

use tauri::State;

use crate::db::models::settings::Settings;
use crate::utils::error::{AppError, CmdResult};
use crate::AppState;

/// 头像最大尺寸（5MB）
const AVATAR_MAX_SIZE: u64 = 5 * 1024 * 1024;
/// 头像目录名
const AVATAR_DIR: &str = "avatars";
/// 头像文件名（固定为 avatar.png，重复上传覆盖）
const AVATAR_FILE: &str = "avatar.png";
/// 支持的扩展名（白名单）
const AVATAR_ALLOWED_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp"];

#[tauri::command]
pub async fn settings_get(state: State<'_, AppState>) -> CmdResult<Settings> {
    state.settings.get().await
}

#[tauri::command]
pub async fn settings_update(
    state: State<'_, AppState>,
    settings: Settings,
) -> CmdResult<Settings> {
    state.settings.update(settings).await
}

#[tauri::command]
pub async fn settings_open_data_dir(state: State<'_, AppState>) -> CmdResult<String> {
    Ok(state.settings.data_dir().to_string_lossy().to_string())
}

/// v2.8.0：上传用户头像
///
/// 把 `source_path` 指定的图片文件复制到 `${data_dir}/avatars/avatar.png`，
/// 写入 `settings.avatar_path`，返回最终存储的绝对路径。
///
/// 校验：
/// - 源文件必须存在
/// - 文件大小 ≤ 5MB
/// - 扩展名在白名单（png/jpg/jpeg/webp）
///
/// 副作用：自动创建 `${data_dir}/avatars/` 目录
#[tauri::command]
pub async fn avatar_upload(
    state: State<'_, AppState>,
    source_path: String,
) -> CmdResult<String> {
    let src = PathBuf::from(&source_path);
    validate_avatar_source(&src)?;

    // 确保 avatars 目录存在
    let avatars_dir = state.data_dir.join(AVATAR_DIR);
    std::fs::create_dir_all(&avatars_dir)?;

    // 固定文件名 avatar.png（覆盖旧头像）
    let dest = avatars_dir.join(AVATAR_FILE);
    std::fs::copy(&src, &dest)?;

    let dest_str = dest.to_string_lossy().into_owned();

    // 写回 settings.avatar_path
    let mut s = state.settings.get().await?;
    s.avatar_path = Some(dest_str.clone());
    state.settings.update(s).await?;

    Ok(dest_str)
}

/// v2.8.0：清除用户头像
///
/// 删除 `${data_dir}/avatars/avatar.png` 物理文件，
/// 并清空 `settings.avatar_path`。
#[tauri::command]
pub async fn avatar_clear(state: State<'_, AppState>) -> CmdResult<()> {
    let mut s = state.settings.get().await?;
    if let Some(p) = s.avatar_path.take() {
        let path = Path::new(&p);
        if path.exists() {
            // 物理删除失败不阻塞（设置仍然要清空）
            let _ = std::fs::remove_file(path);
        }
    }
    // 无论源文件是否存在，都清空设置（避免 dangling path）
    state.settings.update(s).await?;
    Ok(())
}

/// 校验头像源文件
fn validate_avatar_source(src: &Path) -> CmdResult<()> {
    if !src.is_file() {
        return Err(AppError::Invalid(format!(
            "头像源文件不存在或不是文件: {}",
            src.display()
        )));
    }
    let metadata = std::fs::metadata(src)?;
    if metadata.len() > AVATAR_MAX_SIZE {
        return Err(AppError::Invalid(format!(
            "头像文件过大（{} bytes，上限 {} bytes）",
            metadata.len(),
            AVATAR_MAX_SIZE
        )));
    }
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .ok_or_else(|| AppError::Invalid("头像文件无扩展名".into()))?;
    if !AVATAR_ALLOWED_EXTS.contains(&ext.as_str()) {
        return Err(AppError::Invalid(format!(
            "头像格式不支持: .{ext}（仅支持 png/jpg/jpeg/webp）"
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;

    fn touch_file_with_size(path: &Path, size: usize) {
        let mut f = std::fs::File::create(path).unwrap();
        f.write_all(&vec![0u8; size]).unwrap();
        f.sync_all().unwrap();
    }

    #[test]
    fn validate_rejects_missing_file() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("nope.png");
        let r = validate_avatar_source(&p);
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[test]
    fn validate_rejects_oversize() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("big.png");
        touch_file_with_size(&p, (AVATAR_MAX_SIZE + 1) as usize);
        let r = validate_avatar_source(&p);
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[test]
    fn validate_rejects_bad_ext() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("avatar.exe");
        touch_file_with_size(&p, 100);
        let r = validate_avatar_source(&p);
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[test]
    fn validate_rejects_no_ext() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("avatar");
        touch_file_with_size(&p, 100);
        let r = validate_avatar_source(&p);
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[test]
    fn validate_accepts_png() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("avatar.png");
        touch_file_with_size(&p, 1024);
        assert!(validate_avatar_source(&p).is_ok());
    }

    #[test]
    fn validate_accepts_jpg_case_insensitive() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("avatar.JPG");
        touch_file_with_size(&p, 1024);
        assert!(validate_avatar_source(&p).is_ok());
    }

    #[test]
    fn validate_accepts_webp() {
        let dir = tempdir().unwrap();
        let p = dir.path().join("avatar.webp");
        touch_file_with_size(&p, 1024);
        assert!(validate_avatar_source(&p).is_ok());
    }
}
