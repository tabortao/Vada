//! 标签服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::tag::{ActiveModel, Column, Entity, Model};
use crate::db::models::tag::{Tag, TagInput};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 标签服务
#[derive(Clone)]
pub struct TagService {
    db: Arc<DatabaseConnection>,
}

impl TagService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出所有标签（按 name 升序）
    pub async fn list(&self) -> CmdResult<Vec<Tag>> {
        let rows: Vec<Model> = Entity::find()
            .order_by_asc(Column::Name)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 创建或返回已存在的标签（按 (name, scope) 唯一）
    pub async fn create(&self, input: TagInput) -> CmdResult<Tag> {
        let now = now_iso();
        let id = new_uuid();

        let active = ActiveModel {
            id: Set(id),
            name: Set(input.name.clone()),
            color: Set(input.color),
            scope: Set(input.scope.clone()),
            created_at: Set(now),
        };
        // INSERT OR IGNORE 等价物：先 insert，被 UNIQUE 冲突时忽略错误，再回查
        let _ = active.insert(self.db.as_ref()).await;

        let m = Entity::find()
            .filter(Column::Name.eq(input.name))
            .filter(Column::Scope.eq(input.scope))
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::Other("标签创建/查询失败".into()))?;
        Ok(model_to_dto(m))
    }

    /// 按 ID 删除
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let res = Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("标签不存在: {id}")));
        }
        Ok(())
    }
}

fn model_to_dto(m: Model) -> Tag {
    Tag {
        id: m.id,
        name: m.name,
        color: m.color,
        scope: m.scope,
        created_at: m.created_at,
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

    fn sample(name: &str) -> TagInput {
        TagInput {
            name: name.to_string(),
            color: "#5B5BD6".to_string(),
            scope: "task".to_string(),
        }
    }

    #[tokio::test]
    async fn create_and_list_round_trip() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t1 = svc.create(sample("Alpha")).await.unwrap();
        let t2 = svc.create(sample("Beta")).await.unwrap();
        let list = svc.list().await.unwrap();
        // 按 name 升序：Alpha 在前
        assert_eq!(list[0].name, "Alpha");
        assert_eq!(list[1].name, "Beta");
        assert_eq!(t1.color, "#5B5BD6");
        assert_eq!(t2.scope, "task");
    }

    #[tokio::test]
    async fn create_idempotent_on_unique_conflict() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t1 = svc.create(sample("Same")).await.unwrap();
        let t2 = svc.create(sample("Same")).await.unwrap();
        // INSERT IGNORE → 重复 name 仍返回原 id
        assert_eq!(t1.id, t2.id);
    }

    #[tokio::test]
    async fn delete_missing_returns_not_found() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let r = svc.delete("nope").await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[tokio::test]
    async fn delete_existing_succeeds() {
        let db = build_test_db().await;
        let svc = TagService::new(db);
        let t = svc.create(sample("X")).await.unwrap();
        svc.delete(&t.id).await.unwrap();
        assert!(svc.list().await.unwrap().is_empty());
    }
}
