//! 项目文档服务的无状态辅助函数（v2.29.0）
//!
//! 从 `project_doc_service.rs` 拆出，保持单文件 ≤ 500 行。

use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseTransaction, EntityTrait, QueryFilter, QueryOrder, Set};

use crate::db::entities::project_doc::Model as DocModel;
use crate::db::entities::project_doc_version::{
    ActiveModel as VersionActive, Column as VersionCol, Entity as VersionEntity, Model as VersionModel,
};
use crate::db::models::project_doc::{
    ProjectDoc, ProjectDocSummary, ProjectDocVersion, TaskDocLink,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::new_uuid;

/// 每个文档最多保留的版本快照数
const VERSION_LIMIT: usize = 100;

pub(super) fn normalize_title(title: &str) -> String {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        "未命名页面".to_string()
    } else {
        trimmed.to_string()
    }
}

pub(super) fn conflict_error(server: i64, base: i64) -> AppError {
    AppError::Conflict(format!(
        "文档已在其他窗口更新（服务端版本 {server}，你的版本 {base}）"
    ))
}

pub(super) async fn insert_snapshot(
    txn: &DatabaseTransaction,
    doc_id: &str,
    version: i64,
    title: &str,
    content: &str,
    created_at: &str,
) -> CmdResult<()> {
    VersionActive {
        id: Set(new_uuid()),
        doc_id: Set(doc_id.to_string()),
        version: Set(version),
        title: Set(title.to_string()),
        content: Set(content.to_string()),
        created_at: Set(created_at.to_string()),
    }
    .insert(txn)
    .await?;
    Ok(())
}

/// 只保留最近 VERSION_LIMIT 份快照
pub(super) async fn prune_versions(txn: &DatabaseTransaction, doc_id: &str) -> CmdResult<()> {
    let rows = VersionEntity::find()
        .filter(VersionCol::DocId.eq(doc_id.to_string()))
        .order_by_desc(VersionCol::Version)
        .order_by_desc(VersionCol::CreatedAt)
        .all(txn)
        .await?;
    if rows.len() <= VERSION_LIMIT {
        return Ok(());
    }
    let stale: Vec<String> = rows.into_iter().skip(VERSION_LIMIT).map(|m| m.id).collect();
    VersionEntity::delete_many()
        .filter(VersionCol::Id.is_in(stale))
        .exec(txn)
        .await?;
    Ok(())
}

pub(super) fn to_summary(m: &DocModel) -> ProjectDocSummary {
    ProjectDocSummary {
        id: m.id.clone(),
        project_id: m.project_id.clone(),
        parent_id: m.parent_id.clone(),
        title: m.title.clone(),
        sort_order: m.sort_order,
        version: m.version,
        created_at: m.created_at.clone(),
        updated_at: m.updated_at.clone(),
    }
}

pub(super) fn to_dto(m: DocModel) -> ProjectDoc {
    ProjectDoc {
        id: m.id,
        project_id: m.project_id,
        parent_id: m.parent_id,
        title: m.title,
        content: m.content,
        sort_order: m.sort_order,
        version: m.version,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

pub(super) fn to_version_summary(m: &VersionModel) -> ProjectDocVersion {
    ProjectDocVersion {
        id: m.id.clone(),
        doc_id: m.doc_id.clone(),
        version: m.version,
        title: m.title.clone(),
        content_length: m.content.chars().count() as i64,
        created_at: m.created_at.clone(),
    }
}

pub(super) fn to_task_doc_link(m: DocModel) -> TaskDocLink {
    TaskDocLink {
        doc_id: m.id,
        title: m.title,
        project_id: m.project_id,
        updated_at: m.updated_at,
    }
}
