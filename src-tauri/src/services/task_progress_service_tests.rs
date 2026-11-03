//! TaskProgressService 单测（v2.30.7）
//!
//! 内存 SQLite + 真实迁移 SQL 建表，覆盖：
//! - 记录进展（去首尾空白）
//! - 多条进展按创建时间**新 → 旧**返回（活动时间线顺序）
//! - 空内容 / 不存在的任务 / 已软删除任务被拒绝
//! - 编辑进展内容（保留 created_at，刷新 updated_at）
//! - 删除进展 / 删除不存在返回 NotFound
//! - 任务物理删除后进展级联清理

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
    // tasks 外键引用 projects；tasks 表由 entity 建（已含 v2.30.7 的 progress 列）
    for stmt in [
        schema.create_table_from_entity(project::Entity),
        schema.create_table_from_entity(task::Entity),
    ] {
        db.execute(backend.build(&stmt)).await.unwrap();
    }
    // 只执行迁移中的 task_progress_logs 建表 / 索引部分（ALTER tasks 已由 entity 覆盖）
    for stmt in include_str!("../../migrations/0023_task_progress.sql").split(';') {
        // 先剔除注释行，否则带注释的 ALTER 语句不会被识别
        let sql = stmt
            .lines()
            .filter(|line| !line.trim_start().starts_with("--"))
            .collect::<Vec<_>>()
            .join("\n");
        let sql = sql.trim();
        if sql.is_empty() || sql.to_ascii_uppercase().contains("ALTER TABLE") {
            continue;
        }
        db.execute_unprepared(sql).await.unwrap();
    }
    // v2.30.7 二次迭代：0024 只含一条 ALTER（进展记录百分比列），直接执行
    db.execute_unprepared(include_str!(
        "../../migrations/0024_task_progress_log_percent.sql"
    ))
    .await
    .unwrap();
    Arc::new(db)
}

async fn seed_task(db: &DatabaseConnection, deleted_at: Option<String>) -> String {
    let id = new_uuid();
    let now = now_iso();
    task::ActiveModel {
        id: Set(id.clone()),
        project_id: Set(None),
        title: Set("进展测试任务".to_string()),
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

fn input(task_id: &str, content: &str) -> TaskProgressLogInput {
    input_with_progress(task_id, content, 0)
}

fn input_with_progress(task_id: &str, content: &str, progress: i32) -> TaskProgressLogInput {
    TaskProgressLogInput {
        task_id: task_id.to_string(),
        content: content.to_string(),
        progress,
    }
}

async fn setup() -> (Arc<DatabaseConnection>, TaskProgressService, String) {
    let db = build_test_db().await;
    let task_id = seed_task(db.as_ref(), None).await;
    let svc = TaskProgressService::new(db.clone());
    (db, svc, task_id)
}

#[tokio::test]
async fn create_trims_content_and_returns_log() {
    let (_db, svc, task_id) = setup().await;
    let log = svc
        .create(input(&task_id, "  今天完成了接口联调  "))
        .await
        .unwrap();
    assert_eq!(log.task_id, task_id);
    assert_eq!(log.content, "今天完成了接口联调");
    assert!(!log.id.is_empty());
    assert!(!log.created_at.is_empty());
}

#[tokio::test]
async fn create_stores_progress_snapshot() {
    let (_db, svc, task_id) = setup().await;
    let log = svc
        .create(input_with_progress(&task_id, "推进到一半", 60))
        .await
        .unwrap();
    assert_eq!(log.progress, 60, "进展记录应保存写下时的进度");
}

#[tokio::test]
async fn create_clamps_progress_out_of_range() {
    let (_db, svc, task_id) = setup().await;
    let high = svc
        .create(input_with_progress(&task_id, "越界高", 150))
        .await
        .unwrap();
    assert_eq!(high.progress, 100);
    let low = svc
        .create(input_with_progress(&task_id, "越界低", -5))
        .await
        .unwrap();
    assert_eq!(low.progress, 0);
}

#[tokio::test]
async fn list_keeps_progress_per_log() {
    let (_db, svc, task_id) = setup().await;
    let first = svc
        .create(input_with_progress(&task_id, "第一天", 20))
        .await
        .unwrap();
    let second = svc
        .create(input_with_progress(&task_id, "第二天", 45))
        .await
        .unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list[0].id, second.id);
    assert_eq!(list[0].progress, 45);
    assert_eq!(list[1].progress, 20);
    assert_eq!(list[1].id, first.id);
}

#[tokio::test]
async fn update_content_keeps_progress_snapshot() {
    let (_db, svc, task_id) = setup().await;
    let log = svc
        .create(input_with_progress(&task_id, "原始内容", 70))
        .await
        .unwrap();
    let updated = svc
        .update(
            &log.id,
            TaskProgressLogUpdate {
                content: "修改后的内容".to_string(),
            },
        )
        .await
        .unwrap();
    assert_eq!(updated.progress, 70, "编辑内容不改写百分比快照");
}

#[tokio::test]
async fn list_returns_newest_first() {
    let (_db, svc, task_id) = setup().await;
    let first = svc.create(input(&task_id, "第一天")).await.unwrap();
    let second = svc.create(input(&task_id, "第二天")).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(list[0].id, second.id, "最新的进展应排在顶部");
    assert_eq!(list[1].id, first.id);
}

#[tokio::test]
async fn list_is_scoped_to_task() {
    let (db, svc, task_id) = setup().await;
    let other = seed_task(db.as_ref(), None).await;
    svc.create(input(&task_id, "本任务进展")).await.unwrap();
    svc.create(input(&other, "其他任务进展")).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].content, "本任务进展");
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
    let svc = TaskProgressService::new(db.clone());
    let err = svc.create(input(&task_id, "内容")).await.unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn update_edits_content_and_keeps_created_at() {
    let (_db, svc, task_id) = setup().await;
    let log = svc.create(input(&task_id, "原始内容")).await.unwrap();

    let updated = svc
        .update(
            &log.id,
            TaskProgressLogUpdate {
                content: "  修改后的内容  ".to_string(),
            },
        )
        .await
        .unwrap();
    assert_eq!(updated.content, "修改后的内容");
    assert_eq!(updated.created_at, log.created_at, "编辑不改写创建时间");
    assert_ne!(updated.updated_at, log.updated_at, "编辑刷新 updated_at");
}

#[tokio::test]
async fn update_rejects_blank_content() {
    let (_db, svc, task_id) = setup().await;
    let log = svc.create(input(&task_id, "内容")).await.unwrap();
    let err = svc
        .update(
            &log.id,
            TaskProgressLogUpdate {
                content: "   ".to_string(),
            },
        )
        .await
        .unwrap_err();
    assert!(matches!(err, AppError::Invalid(_)));
}

#[tokio::test]
async fn update_missing_log_returns_not_found() {
    let (_db, svc, _task_id) = setup().await;
    let err = svc
        .update(
            "missing-log",
            TaskProgressLogUpdate {
                content: "内容".to_string(),
            },
        )
        .await
        .unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn delete_removes_only_target_log() {
    let (_db, svc, task_id) = setup().await;
    let first = svc.create(input(&task_id, "第一条")).await.unwrap();
    let second = svc.create(input(&task_id, "第二条")).await.unwrap();

    svc.delete(&first.id).await.unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].id, second.id);
}

#[tokio::test]
async fn delete_missing_log_returns_not_found() {
    let (_db, svc, _task_id) = setup().await;
    let err = svc.delete("missing-log").await.unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)));
}

#[tokio::test]
async fn purging_task_cascades_progress_logs() {
    let (db, svc, task_id) = setup().await;
    svc.create(input(&task_id, "将被级联删除")).await.unwrap();

    TaskEntity::delete_by_id(task_id.clone())
        .exec(db.as_ref())
        .await
        .unwrap();

    let list = svc.list(&task_id).await.unwrap();
    assert!(list.is_empty());
}
