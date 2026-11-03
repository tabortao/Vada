//! TaskCommentService 单测（v2.30.0）
//!
//! 内存 SQLite + 真实迁移 SQL 建表，覆盖：
//! - 新建评论（去首尾空白）
//! - 多评论按创建时间升序返回
//! - 空内容 / 不存在的任务 / 已软删除任务被拒绝
//! - 删除评论 / 删除不存在的评论返回 NotFound
//! - 任务物理删除后评论级联清理

use super::*;
use crate::db::entities::{project, task};
use sea_orm::{ConnectionTrait, DbBackend, Schema, Statement};

async fn build_test_db() -> Arc<DatabaseConnection> {
    let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
    let backend = DbBackend::Sqlite;
    db.execute(Statement::from_string(
        backend,
        "PRAGMA foreign_keys = ON".to_owned(),
    ))
    .await
    .unwrap();
    let schema = Schema::new(backend);
    // tasks 外键引用 projects，建表顺序须先 projects
    for stmt in [
        schema.create_table_from_entity(project::Entity),
        schema.create_table_from_entity(task::Entity),
    ] {
        db.execute(backend.build(&stmt)).await.unwrap();
    }
    for stmt in include_str!("../../migrations/0022_task_comments.sql").split(';') {
        let sql = stmt.trim();
        if !sql.is_empty() {
            db.execute_unprepared(sql).await.unwrap();
        }
    }
    Arc::new(db)
}

async fn seed_task(db: &DatabaseConnection, deleted_at: Option<String>) -> String {
    let id = new_uuid();
    let now = now_iso();
    task::ActiveModel {
        id: Set(id.clone()),
        project_id: Set(None),
        title: Set("评论测试任务".to_string()),
        description: Set(None),
        priority: Set(1),
        status: Set("todo".to_string()),
        due_date: Set(None),
        started_at: Set(None),
        completed_at: Set(None),
        estimated_minutes: Set(None),
        actual_minutes: Set(0),
        is_favorite: Set(0),
        inbox: Set(1),
        created_at: Set(now.clone()),
        updated_at: Set(now),
        deleted_at: Set(deleted_at),
        sort_order: Set(0),
        progress: Set(0),
    }
    .insert(db)
    .await
    .unwrap();
    id
}

fn input(task_id: &str, content: &str) -> TaskCommentInput {
    TaskCommentInput {
        task_id: task_id.to_string(),
        content: content.to_string(),
    }
}

async fn setup() -> (Arc<DatabaseConnection>, TaskCommentService, String) {
    let db = build_test_db().await;
    let task_id = seed_task(db.as_ref(), None).await;
    let svc = TaskCommentService::new(db.clone());
    (db, svc, task_id)
}

#[tokio::test]
async fn create_trims_content_and_returns_comment() {
    let (_db, svc, task_id) = setup().await;
    let c = svc
        .create(input(&task_id, "  第一条评论  "))
        .await
        .unwrap();
    assert_eq!(c.task_id, task_id);
    assert_eq!(c.content, "第一条评论");
    assert!(!c.id.is_empty());
    assert!(!c.created_at.is_empty());
}

#[tokio::test]
async fn list_returns_all_comments_oldest_first() {
    let (_db, svc, task_id) = setup().await;
    let first = svc.create(input(&task_id, "第一条")).await.unwrap();
    let second = svc.create(input(&task_id, "第二条")).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(list[0].id, first.id);
    assert_eq!(list[1].id, second.id);
    assert_eq!(list[1].content, "第二条");
}

#[tokio::test]
async fn list_is_scoped_to_task() {
    let (db, svc, task_id) = setup().await;
    let other = seed_task(db.as_ref(), None).await;
    svc.create(input(&task_id, "本任务")).await.unwrap();
    svc.create(input(&other, "其他任务")).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].content, "本任务");
}

#[tokio::test]
async fn create_rejects_blank_content() {
    let (_db, svc, task_id) = setup().await;
    let err = svc.create(input(&task_id, "   ")).await.unwrap_err();
    assert!(matches!(err, AppError::Invalid(_)));
}

#[tokio::test]
async fn create_rejects_missing_task() {
    let (_db, svc, _task_id) = setup().await;
    let err = svc
        .create(input("missing-task", "内容"))
        .await
        .unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn create_rejects_soft_deleted_task() {
    let db = build_test_db().await;
    let task_id = seed_task(db.as_ref(), Some(now_iso())).await;
    let svc = TaskCommentService::new(db.clone());
    let err = svc.create(input(&task_id, "内容")).await.unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn delete_removes_only_target_comment() {
    let (_db, svc, task_id) = setup().await;
    let first = svc.create(input(&task_id, "第一条")).await.unwrap();
    let second = svc.create(input(&task_id, "第二条")).await.unwrap();

    svc.delete(&first.id).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].id, second.id);
}

#[tokio::test]
async fn delete_missing_comment_returns_not_found() {
    let (_db, svc, _task_id) = setup().await;
    let err = svc.delete("missing-comment").await.unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn purging_task_cascades_comments() {
    let (db, svc, task_id) = setup().await;
    svc.create(input(&task_id, "将被级联删除")).await.unwrap();

    TaskEntity::delete_by_id(task_id.clone())
        .exec(db.as_ref())
        .await
        .unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert!(list.is_empty());
}
