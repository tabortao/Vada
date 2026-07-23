//! 设置服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。
//! `bootstrap` 在启动时同步上下文调用（用 `block_on` 启动）。
//!
//! v2.11.13：自动迁移旧版 `com.vada.studio` 路径
//! - 升级 v2.11.10 后 `paths.rs` 兜底改为 `%APPDATA%/Vada`
//! - 但 DB 里 `settings.data_dir` 字段可能仍存着旧版 `com.vada.studio` 路径
//!   （用户在设置页选过、或 v2.11.10 之前的 bootstrap 写过）
//! - 由于 `get()` 仅在 `data_dir.is_none()` 时回填，旧值不会被自动纠正
//! - 现在 `get()` 检测到旧版路径（含 `com.vada.studio` 子串）→ 用 `self.data_dir` 覆盖并持久化
//! - 只针对历史兜底子串 `com.vada.studio`，不会误伤用户手动设置到 `D:\VadaData` 之类
//! - 旧位置 `AppData\Local\com.vada.studio` 实际上只有 Tauri 的 EBWebView 缓存，
//!   Vada 业务数据（项目文件夹、附件、AI、报告）从 v2.11.10 起就写入新位置 → 自动覆盖安全

use std::path::PathBuf;
use std::sync::Arc;

use sea_orm::{ActiveModelTrait, DatabaseConnection, EntityTrait, PaginatorTrait, Set};

use crate::db::entities::settings::{ActiveModel, Entity, Model};
use crate::db::models::settings::Settings;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::now_iso;

/// v2.11.13：旧版 Tauri `app_local_data_dir()` 兜底路径特征子串
///
/// v2.11.10 之前 `paths.rs` 用 `app.path().app_local_data_dir()`，
/// 对 Tauri App ID `com.vada.studio` 解析出 `AppData\Local\com.vada.studio`。
/// 现统一为 `%APPDATA%/Vada`。
///
/// 检测到 `settings.data_dir` 包含此子串时自动迁移。
const LEGACY_DATA_DIR_MARKER: &str = "com.vada.studio";

/// 设置服务
#[derive(Clone)]
pub struct SettingsService {
    db: Arc<DatabaseConnection>,
    data_dir: PathBuf,
}

impl SettingsService {
    pub fn new(db: Arc<DatabaseConnection>, data_dir: PathBuf) -> Self {
        Self { db, data_dir }
    }

    /// 启动时调用：若 settings 表为空，写入默认设置
    pub async fn bootstrap(&self) -> anyhow::Result<()> {
        let count = Entity::find().count(self.db.as_ref()).await?;
        if count == 0 {
            let defaults = Settings::default();
            let payload = serde_json::to_string(&defaults)?;
            let now = now_iso();
            let active = ActiveModel {
                id: Set(1),
                payload: Set(payload),
                updated_at: Set(now),
            };
            active.insert(self.db.as_ref()).await?;
            tracing::info!("初始化默认设置完成");
        }
        Ok(())
    }

    /// 读取设置
    ///
    /// v2.11.13：自动迁移旧版 `com.vada.studio` 路径
    /// - 检测 `settings.data_dir` 含 `com.vada.studio` 子串 → 用运行时路径覆盖
    /// - 持久化回 DB
    /// - 只针对 v2.11.10 之前的 Tauri 默认兜底子串
    pub async fn get(&self) -> CmdResult<Settings> {
        let m: Model = Entity::find_by_id(1i32)
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound("设置不存在".into()))?;
        let mut s: Settings = serde_json::from_str(&m.payload)
            .map_err(|e| AppError::Other(format!("设置解析失败: {e}")))?;

        let runtime_data_dir = self.data_dir.to_string_lossy().to_string();

        // 分支 1：从未设置过 → 用运行时路径填充
        if s.data_dir.is_none() {
            s.data_dir = Some(runtime_data_dir);
        }
        // 分支 2：检测到 v2.11.10 之前的旧版路径 → 自动迁移
        else if s.data_dir.as_deref().unwrap_or("").contains(LEGACY_DATA_DIR_MARKER) {
            tracing::info!(
                "检测到旧版 data_dir '{}'，自动迁移到 '{}'（T-3029 / v2.11.13）",
                s.data_dir.as_deref().unwrap_or(""),
                runtime_data_dir
            );
            s.data_dir = Some(runtime_data_dir.clone());
            // 持久化回 DB：避免每次启动都重复触发迁移逻辑 + 让前端/CLI 立即看到新值
            self.persist(&s).await?;
        }

        Ok(s)
    }

    /// 内部：把 settings 持久化到 DB（v2.11.13 自动迁移专用）
    async fn persist(&self, s: &Settings) -> CmdResult<()> {
        let payload = serde_json::to_string(s)?;
        let now = now_iso();
        let m = Entity::find_by_id(1i32)
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound("设置不存在".into()))?;
        let mut active: ActiveModel = m.into();
        active.payload = Set(payload);
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        Ok(())
    }

    /// 写回设置
    pub async fn update(&self, settings: Settings) -> CmdResult<Settings> {
        self.persist(&settings).await?;
        self.get().await
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmt = schema.create_table_from_entity(Entity);
        db.execute(backend.build(&stmt)).await.unwrap();
        Arc::new(db)
    }

    #[tokio::test]
    async fn bootstrap_writes_default() {
        let db = build_test_db().await;
        let svc = SettingsService::new(db, PathBuf::from("/tmp"));
        svc.bootstrap().await.unwrap();
        let s = svc.get().await.unwrap();
        assert!(s.data_dir.is_some());
        // data_dir 自动回填
        assert_eq!(s.data_dir.as_deref(), Some("/tmp"));
    }

    #[tokio::test]
    async fn bootstrap_is_idempotent() {
        let db = build_test_db().await;
        let svc = SettingsService::new(db, PathBuf::from("/tmp"));
        svc.bootstrap().await.unwrap();
        // 第二次 bootstrap 不应插入新行
        svc.bootstrap().await.unwrap();
        let count = Entity::find().count(svc.db.as_ref()).await.unwrap();
        assert_eq!(count, 1);
    }

    #[tokio::test]
    async fn update_persists_changes() {
        let db = build_test_db().await;
        let svc = SettingsService::new(db, PathBuf::from("/tmp"));
        svc.bootstrap().await.unwrap();
        let mut s = svc.get().await.unwrap();
        s.theme = "dark".to_string();
        svc.update(s).await.unwrap();
        let got = svc.get().await.unwrap();
        assert_eq!(got.theme, "dark");
    }

    /// v2.6.10 / 任务 41-24：提醒弹窗位置持久化
    /// 拖动窗口后 → settings.reminder_popup_position = Some((x, y))；
    /// 下次 reminder_show 读取该值，恢复到用户拖动的位置。
    #[tokio::test]
    async fn reminder_popup_position_round_trip() {
        let db = build_test_db().await;
        let svc = SettingsService::new(db, PathBuf::from("/tmp"));
        svc.bootstrap().await.unwrap();
        // 初始：None
        let s0 = svc.get().await.unwrap();
        assert!(s0.reminder_popup_position.is_none());
        // 模拟用户拖动到 (123.0, 456.0)
        let mut s1 = svc.get().await.unwrap();
        s1.reminder_popup_position = Some((123.0, 456.0));
        svc.update(s1).await.unwrap();
        // 重新读取：位置应保留
        let s2 = svc.get().await.unwrap();
        assert_eq!(s2.reminder_popup_position, Some((123.0, 456.0)));
        // 模拟再次拖动
        let mut s3 = svc.get().await.unwrap();
        s3.reminder_popup_position = Some((789.0, 0.0));
        svc.update(s3).await.unwrap();
        let s4 = svc.get().await.unwrap();
        assert_eq!(s4.reminder_popup_position, Some((789.0, 0.0)));
        // 清除位置（恢复默认右下角）
        let mut s5 = svc.get().await.unwrap();
        s5.reminder_popup_position = None;
        svc.update(s5).await.unwrap();
        let s6 = svc.get().await.unwrap();
        assert!(s6.reminder_popup_position.is_none());
    }

    /// v2.8.0：用户头像路径持久化
    /// 设置头像 → 路径写入 settings.avatar_path；
    /// 清除头像 → 路径设为 None（前端调 `avatar_clear` 物理删除文件）。
    #[tokio::test]
    async fn avatar_path_round_trip() {
        let db = build_test_db().await;
        let svc = SettingsService::new(db, PathBuf::from("/tmp"));
        svc.bootstrap().await.unwrap();
        // 初始：None
        let s0 = svc.get().await.unwrap();
        assert!(s0.avatar_path.is_none());
        // 模拟上传头像成功：写入路径
        let mut s1 = svc.get().await.unwrap();
        s1.avatar_path = Some("D:/VadaData/avatars/avatar.png".to_string());
        svc.update(s1).await.unwrap();
        let s2 = svc.get().await.unwrap();
        assert_eq!(
            s2.avatar_path.as_deref(),
            Some("D:/VadaData/avatars/avatar.png")
        );
        // 模拟清除头像：路径设为 None（物理删除由 avatar_clear 命令负责）
        let mut s3 = svc.get().await.unwrap();
        s3.avatar_path = None;
        svc.update(s3).await.unwrap();
        let s4 = svc.get().await.unwrap();
        assert!(s4.avatar_path.is_none());
    }

    // =================================================================
    // T-3029 / v2.11.13：旧版 data_dir 路径自动迁移
    // =================================================================

    /// 升级场景：DB 里持久化的是 v2.11.10 之前的旧版 `com.vada.studio` 路径
    /// → `get()` 应自动迁移到运行时路径并持久化
    #[tokio::test]
    async fn legacy_data_dir_is_migrated_to_runtime_path() {
        let db = build_test_db().await;
        let runtime = PathBuf::from("/tmp/vada-new");
        let svc = SettingsService::new(db.clone(), runtime.clone());
        svc.bootstrap().await.unwrap();

        // 手动把 DB 里的 data_dir 改写成旧版路径（模拟 v2.11.10 之前的持久化）
        let m = Entity::find_by_id(1i32)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        let mut s: Settings = serde_json::from_str(&m.payload).unwrap();
        s.data_dir = Some(
            "C:\\Users\\tester\\AppData\\Local\\com.vada.studio".to_string(),
        );
        let payload = serde_json::to_string(&s).unwrap();
        let mut active: ActiveModel = m.into();
        active.payload = Set(payload);
        active.updated_at = Set(now_iso());
        active.update(db.as_ref()).await.unwrap();

        // 触发 get()：应检测到旧路径并自动迁移
        let s_after = svc.get().await.unwrap();
        assert_eq!(
            s_after.data_dir.as_deref(),
            Some(runtime.to_string_lossy().as_ref()),
            "旧版 data_dir 应被自动迁移到运行时路径"
        );

        // 验证 DB 已被持久化（第二次 get() 不再触发迁移逻辑）
        let m_after = Entity::find_by_id(1i32)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        let s_db: Settings = serde_json::from_str(&m_after.payload).unwrap();
        assert_eq!(
            s_db.data_dir.as_deref(),
            Some(runtime.to_string_lossy().as_ref()),
            "迁移结果应已持久化到 DB"
        );
    }

    /// 用户场景：DB 里持久化的是用户手动设置的自定义路径（如 `D:\VadaData`）
    /// → `get()` **不应**自动覆盖（避免误伤用户主动选择）
    #[tokio::test]
    async fn user_custom_data_dir_is_not_overwritten() {
        let db = build_test_db().await;
        let runtime = PathBuf::from("/tmp/vada-runtime");
        let svc = SettingsService::new(db.clone(), runtime);
        svc.bootstrap().await.unwrap();

        // 写入用户自定义路径
        let m = Entity::find_by_id(1i32)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        let mut s: Settings = serde_json::from_str(&m.payload).unwrap();
        s.data_dir = Some("D:\\VadaData".to_string());
        let payload = serde_json::to_string(&s).unwrap();
        let mut active: ActiveModel = m.into();
        active.payload = Set(payload);
        active.updated_at = Set(now_iso());
        active.update(db.as_ref()).await.unwrap();

        // get() 不应修改
        let s_after = svc.get().await.unwrap();
        assert_eq!(
            s_after.data_dir.as_deref(),
            Some("D:\\VadaData"),
            "用户自定义 data_dir 不应被自动覆盖"
        );
    }

    /// 边界场景：data_dir 是 None（首次启动 / 用户在 UI 选过 None 之类）
    /// → 走分支 1：直接用运行时路径填充（不持久化，仅内存回填）
    #[tokio::test]
    async fn none_data_dir_is_filled_with_runtime_path() {
        let db = build_test_db().await;
        let runtime = PathBuf::from("/tmp/vada-runtime");
        let svc = SettingsService::new(db.clone(), runtime.clone());
        svc.bootstrap().await.unwrap();

        // 强制把 data_dir 设为 None
        let m = Entity::find_by_id(1i32)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        let mut s: Settings = serde_json::from_str(&m.payload).unwrap();
        s.data_dir = None;
        let payload = serde_json::to_string(&s).unwrap();
        let mut active: ActiveModel = m.into();
        active.payload = Set(payload);
        active.updated_at = Set(now_iso());
        active.update(db.as_ref()).await.unwrap();

        // get()：内存回填
        let s_after = svc.get().await.unwrap();
        assert_eq!(
            s_after.data_dir.as_deref(),
            Some(runtime.to_string_lossy().as_ref())
        );

        // DB 应保持 None（不回写）
        let m_db = Entity::find_by_id(1i32)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        let s_db: Settings = serde_json::from_str(&m_db.payload).unwrap();
        assert!(
            s_db.data_dir.is_none(),
            "分支 1（None）不应回写 DB"
        );
    }
}
