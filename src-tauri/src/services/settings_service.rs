//! 设置服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。
//! `bootstrap` 在启动时同步上下文调用（用 `block_on` 启动）。

use std::path::PathBuf;
use std::sync::Arc;

use sea_orm::{ActiveModelTrait, DatabaseConnection, EntityTrait, PaginatorTrait, Set};

use crate::db::entities::settings::{ActiveModel, Entity, Model};
use crate::db::models::settings::Settings;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::now_iso;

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
    pub async fn get(&self) -> CmdResult<Settings> {
        let m: Model = Entity::find_by_id(1i32)
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound("设置不存在".into()))?;
        let mut s: Settings = serde_json::from_str(&m.payload)
            .map_err(|e| AppError::Other(format!("设置解析失败: {e}")))?;
        if s.data_dir.is_none() {
            s.data_dir = Some(self.data_dir.to_string_lossy().to_string());
        }
        Ok(s)
    }

    /// 写回设置
    pub async fn update(&self, settings: Settings) -> CmdResult<Settings> {
        let payload = serde_json::to_string(&settings)?;
        let now = now_iso();
        let m = Entity::find_by_id(1i32)
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound("设置不存在".into()))?;
        let mut active: ActiveModel = m.into();
        active.payload = Set(payload);
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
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
}
