//! ProjectDocService 单测（v2.29.0）
//!
//! 内存 SQLite + 真实迁移 SQL 建表，覆盖：
//! - 层级创建与同级排序 / 重排
//! - 乐观锁版本冲突与强制覆盖
//! - 版本快照、版本恢复
//! - 文档 ↔ 任务双向关联与项目范围校验
//! - 删除父页面级联清理子页面 / 版本 / 关联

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
    for stmt in [
        schema.create_table_from_entity(project::Entity),
        schema.create_table_from_entity(task::Entity),
    ] {
        db.execute(backend.build(&stmt)).await.unwrap();
    }
    for stmt in include_str!("../../migrations/0021_project_docs.sql").split(';') {
        let sql = stmt.trim();
        if !sql.is_empty() {
            db.execute_unprepared(sql).await.unwrap();
        }
    }
    Arc::new(db)
}

async fn seed_project(db: &DatabaseConnection, name: &str) -> String {
    let id = new_uuid();
    let now = now_iso();
    project::ActiveModel {
        id: Set(id.clone()),
        name: Set(name.to_string()),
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
        sort_order: Set(0),
    }
    .insert(db)
    .await
    .unwrap();
    id
}

async fn seed_task(
    db: &DatabaseConnection,
    project_id: &str,
    title: &str,
    deleted_at: Option<String>,
) -> String {
    let id = new_uuid();
    let now = now_iso();
    task::ActiveModel {
        id: Set(id.clone()),
        project_id: Set(Some(project_id.to_string())),
        title: Set(title.to_string()),
        description: Set(None),
        priority: Set(1),
        status: Set("todo".to_string()),
        due_date: Set(None),
        started_at: Set(None),
        completed_at: Set(None),
        estimated_minutes: Set(None),
        actual_minutes: Set(0),
        is_favorite: Set(0),
        inbox: Set(0),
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

fn create_input(project_id: &str, parent_id: Option<&str>, title: &str) -> ProjectDocCreateInput {
    ProjectDocCreateInput {
        project_id: project_id.to_string(),
        parent_id: parent_id.map(str::to_string),
        title: Some(title.to_string()),
    }
}

fn update_input(title: &str, content: &str, base_version: i64) -> ProjectDocUpdateInput {
    ProjectDocUpdateInput {
        title: title.to_string(),
        content: content.to_string(),
        base_version: Some(base_version),
        snapshot: false,
        force: false,
    }
}

async fn setup() -> (Arc<DatabaseConnection>, ProjectDocService, String) {
    let db = build_test_db().await;
    let pid = seed_project(db.as_ref(), "文档测试项目").await;
    let svc = ProjectDocService::new(db.clone());
    (db, svc, pid)
}

#[tokio::test]
async fn create_builds_hierarchy_and_appends_siblings() {
    let (_db, svc, pid) = setup().await;
    let a = svc.create(create_input(&pid, None, "总览")).await.unwrap();
    let b = svc.create(create_input(&pid, None, "说明")).await.unwrap();
    let a1 = svc
        .create(create_input(&pid, Some(&a.id), "验收条件"))
        .await
        .unwrap();
    let a2 = svc
        .create(create_input(&pid, Some(&a.id), "  "))
        .await
        .unwrap();

    assert_eq!(a.parent_id, None);
    assert_eq!(a.sort_order, 0);
    assert_eq!(b.sort_order, 1);
    assert_eq!(a1.parent_id.as_deref(), Some(a.id.as_str()));
    assert_eq!(a1.sort_order, 0);
    assert_eq!(a2.sort_order, 1);
    assert_eq!(a2.title, "未命名页面");

    let list = svc.list(&pid).await.unwrap();
    assert_eq!(list.len(), 4);
}

#[tokio::test]
async fn create_rejects_parent_from_another_project() {
    let (_db, svc, pid) = setup().await;
    let other_pid = seed_project(_db.as_ref(), "另一个项目").await;
    let foreign = svc
        .create(create_input(&other_pid, None, "外部页面"))
        .await
        .unwrap();
    let err = svc
        .create(create_input(&pid, Some(&foreign.id), "挂错目录"))
        .await
        .unwrap_err();
    assert!(err.to_string().contains("父页面不属于该项目"));
}

#[tokio::test]
async fn update_increments_version_and_rejects_stale_base() {
    let (_db, svc, pid) = setup().await;
    let doc = svc.create(create_input(&pid, None, "页面")).await.unwrap();
    assert_eq!(doc.version, 1);

    let v2 = svc
        .update(&doc.id, update_input("页面", "第一版", 1))
        .await
        .unwrap();
    assert_eq!(v2.version, 2);

    let err = svc
        .update(&doc.id, update_input("页面", "陈旧写入", 1))
        .await
        .unwrap_err();
    assert_eq!(err.to_string(), "版本冲突: 文档已在其他窗口更新（服务端版本 2，你的版本 1）");
    assert!(matches!(err, AppError::Conflict(_)));

    let forced = ProjectDocUpdateInput {
        force: true,
        ..update_input("页面", "强制覆盖", 1)
    };
    let v3 = svc.update(&doc.id, forced).await.unwrap();
    assert_eq!(v3.version, 3);
    assert_eq!(v3.content, "强制覆盖");
}

#[tokio::test]
async fn update_without_changes_keeps_version() {
    let (_db, svc, pid) = setup().await;
    let doc = svc
        .create(create_input(&pid, None, "未命名页面"))
        .await
        .unwrap();
    let same = svc
        .update(&doc.id, update_input("  未命名页面 ", "", 1))
        .await
        .unwrap();
    assert_eq!(same.version, 1);
}

#[tokio::test]
async fn version_snapshot_and_restore_round_trip() {
    let (_db, svc, pid) = setup().await;
    let doc = svc.create(create_input(&pid, None, "验收条件")).await.unwrap();
    svc.update(&doc.id, update_input("验收条件", "V2 内容", 1))
        .await
        .unwrap();
    let mut second = update_input("验收条件", "V3 内容", 2);
    second.snapshot = true;
    let v3 = svc.update(&doc.id, second).await.unwrap();
    assert_eq!(v3.version, 3);

    let versions = svc.versions(&doc.id).await.unwrap();
    assert_eq!(versions.len(), 2);
    assert_eq!(versions[0].version, 3);
    assert_eq!(versions[1].version, 2);
    assert_eq!(versions[1].content_length, "V2 内容".chars().count() as i64);

    let target = svc.version_get(&versions[1].id).await.unwrap();
    assert_eq!(target.content, "V2 内容");

    let restored = svc
        .version_restore(&versions[1].id, 3)
        .await
        .unwrap();
    assert_eq!(restored.version, 4);
    assert_eq!(restored.content, "V2 内容");

    let after = svc.versions(&doc.id).await.unwrap();
    assert_eq!(after.len(), 3);
    assert_eq!(after[0].version, 4);

    let stale = svc.version_restore(&versions[0].id, 3).await.unwrap_err();
    assert!(stale.to_string().contains("版本冲突"));
}

#[tokio::test]
async fn version_restore_backs_up_unsnapshotted_current_content() {
    let (_db, svc, pid) = setup().await;
    let doc = svc.create(create_input(&pid, None, "验收条件")).await.unwrap();
    let mut base = update_input("验收条件", "基准内容", 1);
    base.snapshot = true;
    svc.update(&doc.id, base).await.unwrap();
    svc.update(&doc.id, update_input("验收条件", "当前未快照", 2))
        .await
        .unwrap();

    let versions = svc.versions(&doc.id).await.unwrap();
    assert_eq!(versions.len(), 1);
    let restored = svc
        .version_restore(&versions[0].id, 3)
        .await
        .unwrap();
    assert_eq!(restored.version, 4);
    assert_eq!(restored.content, "基准内容");

    let after = svc.versions(&doc.id).await.unwrap();
    assert_eq!(after.len(), 3);
    assert_eq!(after[0].version, 4);
    // 恢复前未快照的内容被备份到 version 3
    assert_eq!(after[1].version, 3);
    let backup = svc.version_get(&after[1].id).await.unwrap();
    assert_eq!(backup.content, "当前未快照");
}

#[tokio::test]
async fn reorder_updates_root_and_child_orders_only() {
    let (_db, svc, pid) = setup().await;
    let a = svc.create(create_input(&pid, None, "A")).await.unwrap();
    let b = svc.create(create_input(&pid, None, "B")).await.unwrap();
    let c = svc.create(create_input(&pid, None, "C")).await.unwrap();
    let child = svc
        .create(create_input(&pid, Some(&a.id), "A-1"))
        .await
        .unwrap();

    svc.reorder(ProjectDocReorderInput {
        project_id: pid.clone(),
        parent_id: None,
        ordered_ids: vec![c.id.clone(), a.id.clone(), b.id.clone()],
    })
    .await
    .unwrap();

    let roots: Vec<String> = svc
        .list(&pid)
        .await
        .unwrap()
        .into_iter()
        .filter(|d| d.parent_id.is_none())
        .map(|d| (d.sort_order, d.title))
        .collect::<std::collections::BTreeMap<_, _>>()
        .into_values()
        .collect();
    assert_eq!(roots, vec!["C", "A", "B"]);

    let err = svc
        .reorder(ProjectDocReorderInput {
            project_id: pid.clone(),
            parent_id: None,
            ordered_ids: vec![child.id.clone()],
        })
        .await
        .unwrap_err();
    assert!(err.to_string().contains("页面不存在或不属于该目录"));
}

#[tokio::test]
async fn task_links_are_bidirectional_and_project_scoped() {
    let (db, svc, pid) = setup().await;
    let other_pid = seed_project(db.as_ref(), "外部项目").await;
    let doc = svc.create(create_input(&pid, None, "交付目标")).await.unwrap();
    let task_id = seed_task(db.as_ref(), &pid, "编写验收用例", None).await;
    let foreign_task = seed_task(db.as_ref(), &other_pid, "外部任务", None).await;
    let deleted_task = seed_task(db.as_ref(), &pid, "已删除任务", Some(now_iso())).await;

    svc.link_task(&doc.id, &task_id).await.unwrap();
    // 幂等：重复关联不报错
    svc.link_task(&doc.id, &task_id).await.unwrap();

    let doc_tasks = svc.doc_tasks(&doc.id).await.unwrap();
    assert_eq!(doc_tasks.len(), 1);
    assert_eq!(doc_tasks[0].task_id, task_id);
    assert_eq!(doc_tasks[0].title, "编写验收用例");

    let task_docs = svc.task_docs(&task_id).await.unwrap();
    assert_eq!(task_docs.len(), 1);
    assert_eq!(task_docs[0].doc_id, doc.id);
    assert_eq!(task_docs[0].project_id, pid);

    let scope_err = svc.link_task(&doc.id, &foreign_task).await.unwrap_err();
    assert!(scope_err.to_string().contains("同一项目"));
    let deleted_err = svc.link_task(&doc.id, &deleted_task).await.unwrap_err();
    assert!(deleted_err.to_string().contains("任务不存在"));

    svc.unlink_task(&doc.id, &task_id).await.unwrap();
    assert!(svc.doc_tasks(&doc.id).await.unwrap().is_empty());
    assert!(svc.task_docs(&task_id).await.unwrap().is_empty());
}

#[tokio::test]
async fn delete_parent_cascades_children_versions_and_links() {
    let (db, svc, pid) = setup().await;
    let parent = svc.create(create_input(&pid, None, "父页面")).await.unwrap();
    let child = svc
        .create(create_input(&pid, Some(&parent.id), "子页面"))
        .await
        .unwrap();
    svc.update(&child.id, update_input("子页面", "子页面内容", 1))
        .await
        .unwrap();
    let task_id = seed_task(db.as_ref(), &pid, "关联任务", None).await;
    svc.link_task(&child.id, &task_id).await.unwrap();

    assert_eq!(VersionEntity::find().all(db.as_ref()).await.unwrap().len(), 1);
    assert_eq!(LinkEntity::find().all(db.as_ref()).await.unwrap().len(), 1);

    svc.delete(&parent.id).await.unwrap();

    assert!(DocEntity::find().all(db.as_ref()).await.unwrap().is_empty());
    assert!(VersionEntity::find().all(db.as_ref()).await.unwrap().is_empty());
    assert!(LinkEntity::find().all(db.as_ref()).await.unwrap().is_empty());
}
