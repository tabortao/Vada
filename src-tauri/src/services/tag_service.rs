//! 标签服务

use std::sync::Arc;

use crate::db::models::tag::{Tag, TagInput};
use crate::db::DbPool;
use crate::utils::id::{new_uuid, now_iso};

pub struct TagService {
    db: Arc<DbPool>,
}

impl TagService {
    pub fn new(db: Arc<DbPool>) -> Self {
        Self { db }
    }

    pub fn list(&self) -> crate::utils::error::CmdResult<Vec<Tag>> {
        let conn = self.db.get()?;
        let mut stmt = conn.prepare(
            "SELECT id, name, color, scope, created_at FROM tags ORDER BY name ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Tag {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                scope: r.get(3)?,
                created_at: r.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn create(&self, input: TagInput) -> crate::utils::error::CmdResult<Tag> {
        let now = now_iso();
        let id = new_uuid();
        let conn = self.db.get()?;
        conn.execute(
            "INSERT OR IGNORE INTO tags (id, name, color, scope, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![id, input.name, input.color, input.scope, now],
        )?;
        drop(conn);

        // 重新查询（兼容 UNIQUE 冲突的情况）
        let conn = self.db.get()?;
        let tag = conn.query_row(
            "SELECT id, name, color, scope, created_at FROM tags WHERE name=?1 AND scope=?2",
            rusqlite::params![input.name, input.scope],
            |r| {
                Ok(Tag {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    scope: r.get(3)?,
                    created_at: r.get(4)?,
                })
            },
        )?;
        Ok(tag)
    }

    pub fn delete(&self, id: &str) -> crate::utils::error::CmdResult<()> {
        let conn = self.db.get()?;
        let affected = conn.execute("DELETE FROM tags WHERE id=?1", [id])?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("标签不存在: {id}")));
        }
        Ok(())
    }
}
