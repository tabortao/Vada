//! 项目备注服务（SeaORM 异步，v1.9.0）
//!
//! 提供 CRUD：list / get / create / update / delete
//! 备注以纯文本形式存于 `project_notes` 表，图片通过 attachments 表（category='note'）关联。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set,
};

use crate::db::entities::project_note::{
    ActiveModel as NoteActive, Column as NoteCol, Entity as NoteEntity, Model as NoteModel,
};
use crate::db::entities::project::Entity as ProjEntity;
use crate::db::models::project_note::{ProjectNote, ProjectNoteFilter, ProjectNoteInput};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 项目备注服务
#[derive(Clone)]
pub struct ProjectNoteService {
    db: Arc<DatabaseConnection>,
}

impl ProjectNoteService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出备注（按 created_at 倒序）
    pub async fn list(&self, filter: ProjectNoteFilter) -> CmdResult<Vec<ProjectNote>> {
        let mut q = NoteEntity::find();
        if let Some(p) = &filter.project_id {
            q = q.filter(NoteCol::ProjectId.eq(p.clone()));
        }
        let rows = q
            .order_by_desc(NoteCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<ProjectNote> {
        let m = NoteEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("备注不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 创建备注
    pub async fn create(&self, input: ProjectNoteInput) -> CmdResult<ProjectNote> {
        Self::validate_project(&self.db, &input.project_id).await?;
        let now = now_iso();
        let id = new_uuid();
        let active = NoteActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            content: Set(input.content),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 更新备注
    pub async fn update(&self, id: &str, input: ProjectNoteInput) -> CmdResult<ProjectNote> {
        let m = NoteEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("备注不存在: {id}")))?;
        let now = now_iso();
        let mut active: NoteActive = m.into_active_model();
        active.content = Set(input.content);
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 删除备注
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = NoteEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("备注不存在: {id}")))?;
        let active: NoteActive = m.into();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }

    async fn validate_project(db: &DatabaseConnection, project_id: &str) -> CmdResult<()> {
        let exists = ProjEntity::find_by_id(project_id.to_string())
            .one(db)
            .await?
            .is_some();
        if !exists {
            return Err(AppError::NotFound(format!(
                "项目不存在: {project_id}"
            )));
        }
        Ok(())
    }
}

fn model_to_dto(m: NoteModel) -> ProjectNote {
    ProjectNote {
        id: m.id,
        project_id: m.project_id,
        content: m.content,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, project_note};
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(project_note::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_project(db: &DatabaseConnection) -> String {
        let id = new_uuid();
        let now = now_iso();
        project::ActiveModel {
            id: Set(id.clone()),
            name: Set("测试项目".to_string()),
            code: Set(None),
            project_type: Set("other".to_string()),
            phase: Set("pre_consult".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set("/tmp/test".to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        id
    }

    fn sample_input(pid: &str) -> ProjectNoteInput {
        ProjectNoteInput {
            project_id: pid.to_string(),
            content: "今天完成方案初稿".to_string(),
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectNoteService::new(db);
        let n = svc.create(sample_input(&pid)).await.unwrap();
        assert_eq!(n.content, "今天完成方案初稿");
        assert_eq!(n.project_id, pid);
        let got = svc.get(&n.id).await.unwrap();
        assert_eq!(got.id, n.id);
    }

    #[tokio::test]
    async fn create_rejects_missing_project() {
        let db = build_test_db().await;
        let svc = ProjectNoteService::new(db);
        let err = svc
            .create(ProjectNoteInput {
                project_id: "non-existent".to_string(),
                content: "x".to_string(),
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("项目不存在"));
    }

    #[tokio::test]
    async fn list_filters_by_project() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectNoteService::new(db);
        for i in 0..3 {
            let mut input = sample_input(&pid);
            input.content = format!("备注 {i}");
            svc.create(input).await.unwrap();
        }
        let list = svc
            .list(ProjectNoteFilter {
                project_id: Some(pid.clone()),
            })
            .await
            .unwrap();
        assert_eq!(list.len(), 3);
    }

    #[tokio::test]
    async fn update_changes_content() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectNoteService::new(db);
        let n = svc.create(sample_input(&pid)).await.unwrap();
        let updated = svc
            .update(
                &n.id,
                ProjectNoteInput {
                    project_id: pid,
                    content: "已更新内容".to_string(),
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.content, "已更新内容");
    }

    #[tokio::test]
    async fn delete_removes_note() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectNoteService::new(db);
        let n = svc.create(sample_input(&pid)).await.unwrap();
        svc.delete(&n.id).await.unwrap();
        assert!(svc.get(&n.id).await.is_err());
    }
}
