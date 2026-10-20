//! 项目复盘服务（SeaORM 异步，v1.9.0）
//!
//! 提供 CRUD：list / get / create / update / delete
//! 复盘以 title + content + mood 形式存于 `project_reviews` 表。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set,
};

use crate::db::entities::project::Entity as ProjEntity;
use crate::db::entities::project_review::{
    ActiveModel as ReviewActive, Column as ReviewCol, Entity as ReviewEntity, Model as ReviewModel,
};
use crate::db::models::project_review::{ProjectReview, ProjectReviewFilter, ProjectReviewInput};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 项目复盘服务
#[derive(Clone)]
pub struct ProjectReviewService {
    db: Arc<DatabaseConnection>,
}

impl ProjectReviewService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出复盘（按 created_at 倒序）
    pub async fn list(&self, filter: ProjectReviewFilter) -> CmdResult<Vec<ProjectReview>> {
        let mut q = ReviewEntity::find();
        if let Some(p) = &filter.project_id {
            q = q.filter(ReviewCol::ProjectId.eq(p.clone()));
        }
        let rows = q
            .order_by_desc(ReviewCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(model_to_dto).collect())
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<ProjectReview> {
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 创建复盘
    pub async fn create(&self, input: ProjectReviewInput) -> CmdResult<ProjectReview> {
        Self::validate_project(&self.db, &input.project_id).await?;
        let now = now_iso();
        let id = new_uuid();
        let active = ReviewActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            title: Set(input.title),
            content: Set(input.content),
            mood: Set(input.mood),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 更新复盘
    pub async fn update(&self, id: &str, input: ProjectReviewInput) -> CmdResult<ProjectReview> {
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        let now = now_iso();
        let mut active: ReviewActive = m.into_active_model();
        active.title = Set(input.title);
        active.content = Set(input.content);
        active.mood = Set(input.mood);
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 删除复盘
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let m = ReviewEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("复盘不存在: {id}")))?;
        let active: ReviewActive = m.into();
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

fn model_to_dto(m: ReviewModel) -> ProjectReview {
    ProjectReview {
        id: m.id,
        project_id: m.project_id,
        title: m.title,
        content: m.content,
        mood: m.mood,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, project_review};
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(project_review::Entity),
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

    fn sample_input(pid: &str) -> ProjectReviewInput {
        ProjectReviewInput {
            project_id: pid.to_string(),
            title: "方案阶段复盘".to_string(),
            content: "本阶段完成 3 个核心任务".to_string(),
            mood: Some("good".to_string()),
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectReviewService::new(db);
        let r = svc.create(sample_input(&pid)).await.unwrap();
        assert_eq!(r.title, "方案阶段复盘");
        assert_eq!(r.mood.as_deref(), Some("good"));
        let got = svc.get(&r.id).await.unwrap();
        assert_eq!(got.id, r.id);
    }

    #[tokio::test]
    async fn create_rejects_missing_project() {
        let db = build_test_db().await;
        let svc = ProjectReviewService::new(db);
        let err = svc
            .create(ProjectReviewInput {
                project_id: "non-existent".to_string(),
                title: "x".to_string(),
                content: "".to_string(),
                mood: None,
            })
            .await
            .unwrap_err();
        assert!(err.to_string().contains("项目不存在"));
    }

    #[tokio::test]
    async fn list_filters_by_project() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectReviewService::new(db);
        for i in 0..2 {
            let mut input = sample_input(&pid);
            input.title = format!("复盘 {i}");
            svc.create(input).await.unwrap();
        }
        let list = svc
            .list(ProjectReviewFilter {
                project_id: Some(pid.clone()),
            })
            .await
            .unwrap();
        assert_eq!(list.len(), 2);
    }

    #[tokio::test]
    async fn update_changes_fields() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectReviewService::new(db);
        let r = svc.create(sample_input(&pid)).await.unwrap();
        let updated = svc
            .update(
                &r.id,
                ProjectReviewInput {
                    project_id: pid,
                    title: "更新标题".to_string(),
                    content: "更新内容".to_string(),
                    mood: Some("tired".to_string()),
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.title, "更新标题");
        assert_eq!(updated.content, "更新内容");
        assert_eq!(updated.mood.as_deref(), Some("tired"));
    }

    #[tokio::test]
    async fn delete_removes_review() {
        let db = build_test_db().await;
        let pid = seed_project(db.as_ref()).await;
        let svc = ProjectReviewService::new(db);
        let r = svc.create(sample_input(&pid)).await.unwrap();
        svc.delete(&r.id).await.unwrap();
        assert!(svc.get(&r.id).await.is_err());
    }
}
