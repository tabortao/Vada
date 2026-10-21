//! 项目文档服务（v2.29.0）
//!
//! 职责：
//! - 层级页面 CRUD 与同级排序（parent_id + sort_order）
//! - Markdown 正文保存，带乐观锁版本号（version）检测冲突
//! - 版本快照：手动保存 / 5 分钟自动检查点 / 恢复前快照，最多保留 100 份
//! - 文档 ↔ 任务双向关联（同一项目内）
//!
//! 冲突语义：客户端提交 `base_version`，与服务端当前 version 不一致时返回
//! [`AppError::Conflict`]；用户选择覆盖时以 `force=true` 重试。

use std::collections::HashMap;
use std::sync::Arc;

use chrono::{DateTime, Local};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, DatabaseTransaction, EntityTrait,
    QueryFilter, QueryOrder, Set, TransactionTrait,
};

use crate::db::entities::project::Entity as ProjEntity;
use crate::db::entities::project_doc::{
    ActiveModel as DocActive, Column as DocCol, Entity as DocEntity, Model as DocModel,
};
use crate::db::entities::project_doc_task_link::{
    ActiveModel as LinkActive, Column as LinkCol, Entity as LinkEntity,
};
use crate::db::entities::project_doc_version::{
    Column as VersionCol, Entity as VersionEntity,
};
use crate::db::entities::task::{Column as TaskCol, Entity as TaskEntity};
use crate::db::models::project_doc::{
    DocTaskLink, ProjectDoc, ProjectDocCreateInput, ProjectDocReorderInput, ProjectDocSummary,
    ProjectDocUpdateInput, ProjectDocVersion, ProjectDocVersionDetail, TaskDocLink,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

use super::project_doc_support::{
    conflict_error, insert_snapshot, normalize_title, prune_versions, to_dto, to_summary,
    to_task_doc_link, to_version_summary,
};

/// 自动检查点间隔（秒）
const AUTO_SNAPSHOT_SECONDS: i64 = 300;

/// 项目文档服务
#[derive(Clone)]
pub struct ProjectDocService {
    db: Arc<DatabaseConnection>,
}

impl ProjectDocService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出项目下全部页面（列表不含正文，前端据此构建目录树）
    pub async fn list(&self, project_id: &str) -> CmdResult<Vec<ProjectDocSummary>> {
        let rows = DocEntity::find()
            .filter(DocCol::ProjectId.eq(project_id.to_string()))
            .order_by_asc(DocCol::SortOrder)
            .order_by_asc(DocCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.iter().map(to_summary).collect())
    }

    /// 按 ID 查询（含 Markdown 正文）
    pub async fn get(&self, id: &str) -> CmdResult<ProjectDoc> {
        Ok(to_dto(self.require_doc(id).await?))
    }

    /// 新建页面（默认追加到同级末尾）
    pub async fn create(&self, input: ProjectDocCreateInput) -> CmdResult<ProjectDoc> {
        self.require_project(&input.project_id).await?;
        if let Some(parent_id) = &input.parent_id {
            let parent = self.require_doc(parent_id).await?;
            if parent.project_id != input.project_id {
                return Err(AppError::Invalid("父页面不属于该项目".into()));
            }
        }
        let sort_order = self
            .next_sibling_order(&input.project_id, input.parent_id.as_deref())
            .await?;
        let now = now_iso();
        let id = new_uuid();
        DocActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            parent_id: Set(input.parent_id),
            title: Set(normalize_title(input.title.as_deref().unwrap_or(""))),
            content: Set(String::new()),
            sort_order: Set(sort_order),
            version: Set(1),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        }
        .insert(self.db.as_ref())
        .await?;
        self.get(&id).await
    }

    /// 保存页面（自动保存 / 手动保存共用）
    ///
    /// - `base_version` 不一致且未 force → 版本冲突
    /// - 内容无变化且未要求快照 → 直接返回当前文档
    /// - 手动快照或距上次快照超过 5 分钟 → 写入版本快照
    pub async fn update(&self, id: &str, input: ProjectDocUpdateInput) -> CmdResult<ProjectDoc> {
        let current = self.require_doc(id).await?;
        let base = input.base_version.unwrap_or(current.version);
        if !input.force && base != current.version {
            return Err(conflict_error(current.version, base));
        }
        let title = normalize_title(&input.title);
        let changed = title != current.title || input.content != current.content;
        if !changed && !input.snapshot {
            return Ok(to_dto(current));
        }

        let new_version = current.version + 1;
        let now = now_iso();
        let txn = self.db.begin().await?;
        let mut update = DocEntity::update_many()
            .col_expr(DocCol::Title, Expr::value(title.clone()))
            .col_expr(DocCol::Content, Expr::value(input.content.clone()))
            .col_expr(DocCol::Version, Expr::value(new_version))
            .col_expr(DocCol::UpdatedAt, Expr::value(now.clone()))
            .filter(DocCol::Id.eq(id.to_string()));
        if !input.force {
            update = update.filter(DocCol::Version.eq(base));
        }
        let res = update.exec(&txn).await?;
        if res.rows_affected == 0 {
            // 事务随 Err 回滚；重新读取仅为生成冲突信息
            let latest = DocEntity::find_by_id(id.to_string())
                .one(self.db.as_ref())
                .await?
                .map(|m| m.version)
                .unwrap_or(current.version);
            return Err(conflict_error(latest, base));
        }

        let should_snapshot = input.snapshot || self.auto_snapshot_due(&txn, id).await?;
        if should_snapshot {
            insert_snapshot(&txn, id, new_version, &title, &input.content, &now).await?;
            prune_versions(&txn, id).await?;
        }
        txn.commit().await?;
        self.get(id).await
    }

    /// 删除页面（子页面 / 版本 / 任务关联由外键级联清理）
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let res = DocEntity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("页面不存在: {id}")));
        }
        Ok(())
    }

    /// 同级重排（ordered_ids 的顺序即新的 sort_order 0..n）
    pub async fn reorder(&self, input: ProjectDocReorderInput) -> CmdResult<()> {
        let txn = self.db.begin().await?;
        for (idx, id) in input.ordered_ids.iter().enumerate() {
            let mut q = DocEntity::update_many()
                .col_expr(DocCol::SortOrder, Expr::value(idx as i32))
                .filter(DocCol::Id.eq(id.clone()))
                .filter(DocCol::ProjectId.eq(input.project_id.clone()));
            q = match &input.parent_id {
                Some(p) => q.filter(DocCol::ParentId.eq(p.clone())),
                None => q.filter(DocCol::ParentId.is_null()),
            };
            let res = q.exec(&txn).await?;
            if res.rows_affected == 0 {
                return Err(AppError::NotFound(format!(
                    "页面不存在或不属于该目录: {id}"
                )));
            }
        }
        txn.commit().await?;
        Ok(())
    }

    /// 版本快照列表（新 → 旧）
    pub async fn versions(&self, doc_id: &str) -> CmdResult<Vec<ProjectDocVersion>> {
        self.require_doc(doc_id).await?;
        let rows = VersionEntity::find()
            .filter(VersionCol::DocId.eq(doc_id.to_string()))
            .order_by_desc(VersionCol::Version)
            .order_by_desc(VersionCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.iter().map(to_version_summary).collect())
    }

    /// 版本快照详情（含 Markdown 正文）
    pub async fn version_get(&self, version_id: &str) -> CmdResult<ProjectDocVersionDetail> {
        let m = VersionEntity::find_by_id(version_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("版本不存在: {version_id}")))?;
        Ok(ProjectDocVersionDetail {
            id: m.id,
            doc_id: m.doc_id,
            version: m.version,
            title: m.title,
            content: m.content,
            created_at: m.created_at,
        })
    }

    /// 恢复历史版本：当前内容先入快照，再写入目标版本内容
    pub async fn version_restore(
        &self,
        version_id: &str,
        base_version: i64,
    ) -> CmdResult<ProjectDoc> {
        let v = VersionEntity::find_by_id(version_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("版本不存在: {version_id}")))?;
        let current = self.require_doc(&v.doc_id).await?;
        if base_version != current.version {
            return Err(conflict_error(current.version, base_version));
        }

        let new_version = current.version + 1;
        let now = now_iso();
        let txn = self.db.begin().await?;
        // 先把待覆盖的当前内容写入快照（同一版本已有快照时跳过，避免重复）
        let current_snapshotted = VersionEntity::find()
            .filter(VersionCol::DocId.eq(v.doc_id.clone()))
            .filter(VersionCol::Version.eq(current.version))
            .one(&txn)
            .await?
            .is_some();
        if !current_snapshotted {
            insert_snapshot(
                &txn,
                &v.doc_id,
                current.version,
                &current.title,
                &current.content,
                &now,
            )
            .await?;
        }
        let res = DocEntity::update_many()
            .col_expr(DocCol::Title, Expr::value(v.title.clone()))
            .col_expr(DocCol::Content, Expr::value(v.content.clone()))
            .col_expr(DocCol::Version, Expr::value(new_version))
            .col_expr(DocCol::UpdatedAt, Expr::value(now.clone()))
            .filter(DocCol::Id.eq(v.doc_id.clone()))
            .filter(DocCol::Version.eq(base_version))
            .exec(&txn)
            .await?;
        if res.rows_affected == 0 {
            return Err(conflict_error(current.version, base_version));
        }
        insert_snapshot(
            &txn,
            &v.doc_id,
            new_version,
            &v.title,
            &v.content,
            &now,
        )
        .await?;
        prune_versions(&txn, &v.doc_id).await?;
        txn.commit().await?;
        self.get(&v.doc_id).await
    }

    /// 关联任务（仅允许同一项目内、未软删除的任务）
    pub async fn link_task(&self, doc_id: &str, task_id: &str) -> CmdResult<()> {
        let doc = self.require_doc(doc_id).await?;
        let task = TaskEntity::find_by_id(task_id.to_string())
            .filter(TaskCol::DeletedAt.is_null())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {task_id}")))?;
        if task.project_id.as_deref() != Some(doc.project_id.as_str()) {
            return Err(AppError::Invalid("只能关联同一项目内的任务".into()));
        }
        let exists = LinkEntity::find()
            .filter(LinkCol::DocId.eq(doc_id.to_string()))
            .filter(LinkCol::TaskId.eq(task_id.to_string()))
            .one(self.db.as_ref())
            .await?
            .is_some();
        if !exists {
            LinkActive {
                doc_id: Set(doc_id.to_string()),
                task_id: Set(task_id.to_string()),
                created_at: Set(now_iso()),
            }
            .insert(self.db.as_ref())
            .await?;
        }
        Ok(())
    }

    /// 取消任务关联
    pub async fn unlink_task(&self, doc_id: &str, task_id: &str) -> CmdResult<()> {
        LinkEntity::delete_many()
            .filter(LinkCol::DocId.eq(doc_id.to_string()))
            .filter(LinkCol::TaskId.eq(task_id.to_string()))
            .exec(self.db.as_ref())
            .await?;
        Ok(())
    }

    /// 文档关联的任务列表（用于「正在推进的工作」）
    pub async fn doc_tasks(&self, doc_id: &str) -> CmdResult<Vec<DocTaskLink>> {
        self.require_doc(doc_id).await?;
        let links = LinkEntity::find()
            .filter(LinkCol::DocId.eq(doc_id.to_string()))
            .order_by_desc(LinkCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        let task_ids: Vec<String> = links.iter().map(|l| l.task_id.clone()).collect();
        if task_ids.is_empty() {
            return Ok(vec![]);
        }
        let tasks = TaskEntity::find()
            .filter(TaskCol::Id.is_in(task_ids.clone()))
            .filter(TaskCol::DeletedAt.is_null())
            .all(self.db.as_ref())
            .await?;
        let map: HashMap<String, DocTaskLink> = tasks
            .into_iter()
            .map(|t| {
                (
                    t.id.clone(),
                    DocTaskLink {
                        task_id: t.id,
                        title: t.title,
                        status: t.status,
                        priority: t.priority,
                    },
                )
            })
            .collect();
        Ok(task_ids.into_iter().filter_map(|id| map.get(&id).cloned()).collect())
    }

    /// 任务关联的文档列表（任务详情面板跳转用）
    pub async fn task_docs(&self, task_id: &str) -> CmdResult<Vec<TaskDocLink>> {
        let links = LinkEntity::find()
            .filter(LinkCol::TaskId.eq(task_id.to_string()))
            .order_by_desc(LinkCol::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        let doc_ids: Vec<String> = links.iter().map(|l| l.doc_id.clone()).collect();
        if doc_ids.is_empty() {
            return Ok(vec![]);
        }
        let docs = DocEntity::find()
            .filter(DocCol::Id.is_in(doc_ids.clone()))
            .all(self.db.as_ref())
            .await?;
        let map: HashMap<String, TaskDocLink> = docs
            .into_iter()
            .map(|d| (d.id.clone(), to_task_doc_link(d)))
            .collect();
        Ok(doc_ids.into_iter().filter_map(|id| map.get(&id).cloned()).collect())
    }

    async fn require_project(&self, project_id: &str) -> CmdResult<()> {
        let exists = ProjEntity::find_by_id(project_id.to_string())
            .one(self.db.as_ref())
            .await?
            .is_some();
        if !exists {
            return Err(AppError::NotFound(format!("项目不存在: {project_id}")));
        }
        Ok(())
    }

    async fn require_doc(&self, id: &str) -> CmdResult<DocModel> {
        DocEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("页面不存在: {id}")))
    }

    async fn next_sibling_order(
        &self,
        project_id: &str,
        parent_id: Option<&str>,
    ) -> CmdResult<i32> {
        let mut q = DocEntity::find().filter(DocCol::ProjectId.eq(project_id.to_string()));
        q = match parent_id {
            Some(p) => q.filter(DocCol::ParentId.eq(p.to_string())),
            None => q.filter(DocCol::ParentId.is_null()),
        };
        let max = q
            .order_by_desc(DocCol::SortOrder)
            .one(self.db.as_ref())
            .await?
            .map(|m| m.sort_order)
            .unwrap_or(-1);
        Ok(max + 1)
    }

    async fn auto_snapshot_due(
        &self,
        txn: &DatabaseTransaction,
        doc_id: &str,
    ) -> CmdResult<bool> {
        let latest = VersionEntity::find()
            .filter(VersionCol::DocId.eq(doc_id.to_string()))
            .order_by_desc(VersionCol::CreatedAt)
            .one(txn)
            .await?;
        let Some(latest) = latest else {
            return Ok(true);
        };
        let created = DateTime::parse_from_rfc3339(&latest.created_at).ok();
        let Some(created) = created else {
            return Ok(true);
        };
        Ok(Local::now().timestamp() - created.timestamp() >= AUTO_SNAPSHOT_SECONDS)
    }
}

#[cfg(test)]
#[path = "project_doc_service_tests.rs"]
mod tests;
