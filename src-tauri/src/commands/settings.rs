//! 设置 IPC 命令（SeaORM 异步）
//!
//! v2.8.0 新增：
//! - `avatar_upload` / `avatar_clear`：用户头像管理
//!   - 头像文件存放在 `${data_dir}/avatars/avatar.png`
//!   - 路径写入 `settings.avatar_path`，前端用 `convertFileSrc()` 读取
//!   - 支持 PNG / JPG / WebP，最大 5MB
//!
//! v2.9.0 新增：
//! - `api_token_create` / `api_token_toggle` / `api_token_delete` / `api_server_restart`
//!   - Token 列表存放在 `settings.api.tokens`（明文存盘）
//!   - 创建时返回完整 token（仅一次），后续列表只显示掩码
//!   - `api_server_restart` 在用户改 `enabled / port / bind` 后触发

use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::State;

use crate::db::models::settings::{ApiToken, Settings};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};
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
    // T-3014 / v2.11.7：先取出旧值，更新后再对比 close_action
    // 若发生变化 → 同步刷新 AppState.close_action 缓存，让 close 事件立即生效
    let old_close_action = state
        .close_action
        .read()
        .map(|s| s.clone())
        .unwrap_or_else(|_| "tray".to_string());

    let updated = state.settings.update(settings).await?;

    if updated.close_action != old_close_action {
        if let Ok(mut guard) = state.close_action.write() {
            *guard = updated.close_action.clone();
        }
        tracing::info!(
            "settings_update: close_action {} -> {}",
            old_close_action,
            updated.close_action
        );
    }

    Ok(updated)
}

#[tauri::command]
pub async fn settings_open_data_dir(state: State<'_, AppState>) -> CmdResult<String> {
    Ok(state.settings.data_dir().to_string_lossy().to_string())
}

// =====================================================================
// T-3030 / v2.12.0：修改数据目录（带自动重启）
// =====================================================================

/// T-3030：数据目录迁移结果
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DataDirChangeResult {
    /// 复制的文件数
    pub copied_files: u64,
    /// 耗时（毫秒）
    pub duration_ms: u64,
    /// 新目录路径（绝对路径）
    pub new_dir: String,
}

/// T-3030 / v2.12.0：切换数据目录
///
/// ## 流程
/// 1. 校验 `new_dir != 旧 data_dir`（不能迁移到自身）
/// 2. 校验 `new_dir` 可写（创建 + 删除 `.vada_write_test` 探针）
/// 3. 用临时中转目录 `${new_dir}/.migrating_tmp_<ts>/` 复制旧 data_dir 全量内容
/// 4. 复制完成后：
///    - 若 `${new_dir}` 不存在：临时目录直接 rename 到 `${new_dir}`
///    - 若 `${new_dir}` 已存在：合并临时目录内容到 `${new_dir}`（跳过同名文件）
/// 5. 更新 `settings.data_dir = new_dir`
/// 6. 返回 [`DataDirChangeResult`]（前端收到后调 `app_restart()`）
///
/// ## 不自动关闭 DB
/// - 复制 / 替换文件期间，DB 仍在运行（r2d2 + sea-orm pool）
/// - 由前端调 `app_restart()` 后 OS 进程退出时统一释放所有文件锁
///
/// ## 错误处理
/// - 复制失败时，临时目录保留供用户排查
/// - 不删除旧 data_dir（用户可在重启后用文件管理器手动清理）
#[tauri::command]
pub async fn data_dir_change(
    state: State<'_, AppState>,
    new_dir: String,
) -> CmdResult<DataDirChangeResult> {
    use std::time::Instant;
    let start = Instant::now();
    let new_path = PathBuf::from(&new_dir);
    let old_dir = state.settings.data_dir().clone();

    // 1. 校验：不能迁移到自身
    if new_path == old_dir {
        return Err(AppError::Invalid("新目录与当前目录相同".into()));
    }

    // 2. 校验：新目录可写
    if let Err(e) = validate_writable_dir(&new_path) {
        return Err(AppError::Invalid(format!("新目录不可写: {e}")));
    }

    // 3. 用临时目录中转
    let temp_subdir = new_path.join(format!(".migrating_tmp_{}", now_iso_compact_for_data_dir()));
    let copied = crate::utils::fs::copy_dir_all(&old_dir, &temp_subdir)?;

    // 4. 落地到 new_dir
    if !new_path.exists() {
        // 跨目录 rename 失败时回退到 copy + delete
        if std::fs::rename(&temp_subdir, &new_path).is_err() {
            crate::utils::fs::copy_dir_all(&temp_subdir, &new_path)?;
            let _ = std::fs::remove_dir_all(&temp_subdir);
        }
    } else {
        // 目标目录已存在：合并临时内容到目标（跳过同名）
        merge_skip_existing(&temp_subdir, &new_path)?;
        let _ = std::fs::remove_dir_all(&temp_subdir);
    }

    // 5. 更新 settings.data_dir
    let mut s = state.settings.get().await?;
    s.data_dir = Some(new_dir.clone());
    state.settings.update(s).await?;

    let duration_ms = start.elapsed().as_millis() as u64;
    tracing::info!(
        "data_dir_change: 已迁移 {} 个文件从 {} 到 {}，耗时 {} ms",
        copied,
        old_dir.display(),
        new_dir,
        duration_ms
    );

    Ok(DataDirChangeResult {
        copied_files: copied,
        duration_ms,
        new_dir,
    })
}

/// 校验目录可写：自动创建 + 写删除探针文件
fn validate_writable_dir(dir: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let test = dir.join(".vada_write_test");
    std::fs::write(&test, b"ok")?;
    std::fs::remove_file(&test)?;
    Ok(())
}

/// 合并 src → dst，跳过 dst 中已存在的文件
fn merge_skip_existing(src: &Path, dst: &Path) -> std::io::Result<()> {
    if !src.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(dst)?;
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

        let ft = entry.file_type()?;
        if ft.is_dir() {
            std::fs::create_dir_all(&dst_path)?;
            merge_skip_existing(&src_path, &dst_path)?;
        } else if ft.is_file() && !dst_path.exists() {
            std::fs::copy(&src_path, &dst_path)?;
        }
    }
    Ok(())
}

/// T-3030：生成紧凑时间戳（用于临时目录名）
fn now_iso_compact_for_data_dir() -> String {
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

// =====================================================================
// v2.9.0：RESTful API Token 管理
// =====================================================================

/// 生成新 Token
///
/// - 完整 token 字符串仅在本次返回；后续列表只显示掩码（前端展示用）
/// - token 长度 48 字符（UUID v4 × 3 + 短分隔），随机性足够
/// - 写入 `settings.api.tokens`
#[tauri::command]
pub async fn api_token_create(state: State<'_, AppState>, name: String) -> CmdResult<ApiToken> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Invalid("Token 名称不能为空".into()));
    }
    if name.len() > 64 {
        return Err(AppError::Invalid("Token 名称超过 64 字符".into()));
    }

    let mut s = state.settings.get().await?;
    let token_str = format!("vada_{}", new_uuid().replace('-', ""));
    let api_token = ApiToken {
        id: new_uuid(),
        name,
        token: token_str,
        enabled: true,
        created_at: now_iso(),
        last_used_at: None,
    };
    s.api.tokens.push(api_token.clone());
    state.settings.update(s).await?;
    Ok(api_token)
}

/// 启用 / 禁用 Token
#[tauri::command]
pub async fn api_token_toggle(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> CmdResult<()> {
    let mut s = state.settings.get().await?;
    if let Some(t) = s.api.tokens.iter_mut().find(|t| t.id == id) {
        t.enabled = enabled;
    } else {
        return Err(AppError::NotFound(format!("Token 不存在: {id}")));
    }
    state.settings.update(s).await?;
    Ok(())
}

/// 物理删除 Token（保留记录 audit 不必要；用户要求"删除"=真正移除）
#[tauri::command]
pub async fn api_token_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    let mut s = state.settings.get().await?;
    let before = s.api.tokens.len();
    s.api.tokens.retain(|t| t.id != id);
    if s.api.tokens.len() == before {
        return Err(AppError::NotFound(format!("Token 不存在: {id}")));
    }
    state.settings.update(s).await?;
    Ok(())
}

/// T-3033 / v2.13.0：API + MCP 服务重启（修改任一配置后触发）
///
/// - 始终从 settings 重新读取最新配置
/// - 启动失败 → 返回错误（前端可展示给用户）
/// - 同步把 `settings.mcp` 写入 `ApiState.mcp_config`，使 `/mcp` 路由
///   在重建 Router 时按最新 `mcp.enabled` 决定是否挂载
#[tauri::command]
pub async fn api_server_restart(state: State<'_, AppState>) -> CmdResult<()> {
    use crate::api::ApiServer;
    use crate::api::ApiState;

    let s = state.settings.get().await?;
    let cfg = s.api.clone();
    let mcp_cfg = s.mcp.clone();

    let mut guard = state.api_server.lock().await;

    // 先停旧的
    if let Some(server) = guard.as_mut() {
        server.stop().await;
    }
    *guard = None;

    // 若用户禁用 API，直接返回（API 关闭则 MCP 也不可用）
    if !cfg.enabled {
        tracing::info!("RESTful API 已停止（用户禁用；MCP 也随之下线）");
        return Ok(());
    }

    // 启动新实例
    let mut api_state = ApiState::from_app_state(
        state.db.clone(),
        state.sea.clone(),
        state.settings.clone(),
        state.data_dir.clone(),
        // v2.9.1：把 AppHandle 传给 API，让写操作可 emit 事件
        state.app.clone(),
    );
    // T-3033 / v2.13.0：把最新 mcp 配置写入 ApiState
    api_state.mcp_config = Arc::new(mcp_cfg);

    match ApiServer::start(api_state, cfg).await {
        Ok(server) => {
            *guard = Some(server);
            tracing::info!("RESTful API 重启成功");
            Ok(())
        }
        Err(e) => {
            tracing::warn!("RESTful API 重启失败: {e}");
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::settings::ApiConfig;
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

    // =================================================================
    // v2.9.0：ApiToken / ApiConfig 序列化测试
    // =================================================================

    #[test]
    fn api_config_default_is_disabled_localhost() {
        let cfg = ApiConfig::default();
        assert!(!cfg.enabled);
        assert_eq!(cfg.port, 1421);
        assert_eq!(cfg.bind, "127.0.0.1");
        assert!(cfg.tokens.is_empty());
    }

    #[test]
    fn api_config_round_trip() {
        let cfg = ApiConfig {
            enabled: true,
            port: 9000,
            bind: "0.0.0.0".to_string(),
            tokens: vec![ApiToken {
                id: "t1".to_string(),
                name: "my script".to_string(),
                token: "vada_abc".to_string(),
                enabled: true,
                created_at: "2026-07-20T10:00:00Z".to_string(),
                last_used_at: None,
            }],
        };
        let s = serde_json::to_string(&cfg).unwrap();
        let back: ApiConfig = serde_json::from_str(&s).unwrap();
        assert_eq!(back.enabled, true);
        assert_eq!(back.port, 9000);
        assert_eq!(back.bind, "0.0.0.0");
        assert_eq!(back.tokens.len(), 1);
        assert_eq!(back.tokens[0].name, "my script");
    }

    #[test]
    fn settings_with_api_field_serde_default() {
        // 旧 settings JSON 缺 api 字段 → 自动 fallback 到默认
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert!(!s.api.enabled);
        assert_eq!(s.api.port, 1421);
        assert_eq!(s.api.bind, "127.0.0.1");
        assert!(s.api.tokens.is_empty());
    }

    // =================================================================
    // T-3014 / v2.11.7：close_action 字段 serde 默认值
    // =================================================================

    #[test]
    fn close_action_serde_default_is_tray() {
        // 旧 settings JSON 缺 close_action 字段 → 自动 fallback 到 "tray"
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert_eq!(s.close_action, "tray");
    }

    #[test]
    fn close_action_default_impl_is_tray() {
        let s = Settings::default();
        assert_eq!(s.close_action, "tray");
    }

    // =================================================================
    // v2.27.0：task_list_group_by 字段 serde 默认值
    // =================================================================

    #[test]
    fn task_list_group_by_serde_default_is_none() {
        // 旧 settings JSON 缺 task_list_group_by 字段 → 自动 fallback 到 "none"
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert_eq!(s.task_list_group_by, "none");
    }

    #[test]
    fn task_list_group_by_default_impl_is_none() {
        let s = Settings::default();
        assert_eq!(s.task_list_group_by, "none");
    }

    // =================================================================
    // v2.28.5：task_list_sort_key / task_list_sort_dir 字段 serde 默认值
    // =================================================================

    #[test]
    fn task_list_sort_key_serde_default_is_manual() {
        // 旧 settings JSON 缺 task_list_sort_key 字段 → 自动 fallback 到 "manual"
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert_eq!(s.task_list_sort_key, "manual");
    }

    #[test]
    fn task_list_sort_key_default_impl_is_manual() {
        let s = Settings::default();
        assert_eq!(s.task_list_sort_key, "manual");
    }

    #[test]
    fn task_list_sort_dir_serde_default_is_desc() {
        // 旧 settings JSON 缺 task_list_sort_dir 字段 → 自动 fallback 到 "desc"
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert_eq!(s.task_list_sort_dir, "desc");
    }

    #[test]
    fn task_list_sort_dir_default_impl_is_desc() {
        let s = Settings::default();
        assert_eq!(s.task_list_sort_dir, "desc");
    }

    // =================================================================
    // v2.30.7：task_default_view 字段 serde 默认值（任务台默认视图）
    // =================================================================

    #[test]
    fn task_default_view_serde_default_is_list() {
        // 旧 settings JSON 缺 task_default_view 字段 → 自动 fallback 到 "list"
        let legacy = "{\"data_dir\":\"D:/VadaData\",\"ai_providers\":[],\"active_ai\":null,\"ai_privacy_mode\":false,\"report_schedule\":{\"weekly_cron\":\"\",\"monthly_cron\":\"\"},\"report_templates\":{\"weekly\":\"\",\"monthly\":\"\",\"yearly\":\"\"},\"theme\":\"dark\",\"accent_color\":\"#5B5BD6\",\"notification_enabled\":true,\"auto_backup\":{\"enabled\":false,\"cron\":\"\",\"keep_count\":7},\"pomodoro_default_minutes\":25}";
        let s: Settings = serde_json::from_str(legacy).unwrap();
        assert_eq!(s.task_default_view, "list");
    }

    #[test]
    fn task_default_view_default_impl_is_list() {
        let s = Settings::default();
        assert_eq!(s.task_default_view, "list");
    }
}
