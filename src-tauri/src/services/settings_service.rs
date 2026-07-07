//! 设置服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。
//! `bootstrap` 在启动时同步上下文调用（用 `block_on` 启动）。

use std::path::PathBuf;
use std::sync::Arc;

use sea_orm::{ActiveModelTrait, DatabaseConnection, EntityTrait, PaginatorTrait, Set};

use crate::db::entities::settings::{ActiveModel, Column, Entity, Model};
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
}
