//! 设置服务

use std::path::PathBuf;
use std::sync::Arc;

use crate::db::models::settings::Settings;
use crate::db::DbPool;
use crate::utils::error::{AppError, CmdResult};

pub struct SettingsService {
    db: Arc<DbPool>,
    data_dir: PathBuf,
}

impl SettingsService {
    pub fn new(db: Arc<DbPool>, data_dir: PathBuf) -> Self {
        Self { db, data_dir }
    }

    /// 启动时调用：若 settings 表为空，写入默认设置
    pub fn bootstrap(&self) -> anyhow::Result<()> {
        let conn = self.db.get()?;
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0))?;
        if count == 0 {
            let defaults = Settings::default();
            let payload = serde_json::to_string(&defaults)?;
            let now = crate::utils::id::now_iso();
            conn.execute(
                "INSERT INTO settings (id, payload, updated_at) VALUES (1, ?1, ?2)",
                rusqlite::params![payload, now],
            )?;
            tracing::info!("初始化默认设置完成");
        }
        Ok(())
    }

    /// 读取设置
    pub fn get(&self) -> CmdResult<Settings> {
        let conn = self.db.get()?;
        let payload: String = conn.query_row(
            "SELECT payload FROM settings WHERE id=1",
            [],
            |r| r.get(0),
        )?;
        let mut s: Settings = serde_json::from_str(&payload)
            .map_err(|e| AppError::Other(format!("设置解析失败: {e}")))?;
        // 自动回填 data_dir
        if s.data_dir.is_none() {
            s.data_dir = Some(self.data_dir.to_string_lossy().to_string());
        }
        Ok(s)
    }

    /// 写回设置
    pub fn update(&self, settings: Settings) -> CmdResult<Settings> {
        let payload = serde_json::to_string(&settings)?;
        let now = crate::utils::id::now_iso();
        let conn = self.db.get()?;
        conn.execute(
            "UPDATE settings SET payload=?1, updated_at=?2 WHERE id=1",
            rusqlite::params![payload, now],
        )?;
        drop(conn);
        self.get()
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }
}
