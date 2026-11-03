//! 任务进展记录服务（v2.30.7）
//!
//! 职责（任务详情「工作区 → 活动时间线」）：
//! - 列出任务的进展记录（新 → 旧，活动流阅读顺序）
//! - 记录一条进展（内容去首尾空白后不得为空；任务须存在且未软删除）
//! - 编辑进展内容（不改写创建时间，只刷新 updated_at）
//! - 删除进展
//!
//! 进度百分比（tasks.progress）由 `task_update` 独立保存；
//! 每条进展还会快照「写下这条进展时的进度」（0-100），供活动时间线展示。

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::task::{Column as TaskCol, Entity as TaskEntity};
use crate::db::entities::task_progress_log::{ActiveModel, Column, Entity, Model};
use crate::db::models::task_progress_log::{
    TaskProgressLog, TaskProgressLogInput, TaskProgressLogUpdate,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 任务进展记录服务
#[derive(Clone)]
pub struct TaskProgressService {
    db: Arc<DatabaseConnection>,
}

impl TaskProgressService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出任务的全部进展（新 → 旧，最新的在「活动时间线」顶部）
    pub async fn list(&self, task_id: &str) -> CmdResult<Vec<TaskProgressLog>> {
        let rows = Entity::find()
            .filter(Column::TaskId.eq(task_id.to_string()))
            .order_by_desc(Column::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.iter().map(to_dto).collect())
    }

    /// 记录一条进展
    pub async fn create(&self, input: TaskProgressLogInput) -> CmdResult<TaskProgressLog> {
        let content = input.content.trim();
        if content.is_empty() {
            return Err(AppError::Invalid("进展内容不能为空".into()));
        }
        let task_exists = TaskEntity::find_by_id(input.task_id.clone())
            .filter(TaskCol::DeletedAt.is_null())
            .one(self.db.as_ref())
            .await?
            .is_some();
        if !task_exists {
            return Err(AppError::NotFound(format!("任务不存在: {}", input.task_id)));
        }

        let now = now_iso();
        let inserted = ActiveModel {
            id: Set(new_uuid()),
            task_id: Set(input.task_id),
            content: Set(content.to_string()),
            // 越界值 clamp：进度只允许 0-100（前端滑块已限制，这里兜底防止 API/IPC 脏数据）
            progress: Set(input.progress.clamp(0, 100)),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        }
        .insert(self.db.as_ref())
        .await?;
        Ok(to_dto(&inserted))
    }

    /// 编辑进展内容（保留原创建时间，刷新 updated_at）
    pub async fn update(
        &self,
        id: &str,
        input: TaskProgressLogUpdate,
    ) -> CmdResult<TaskProgressLog> {
        let content = input.content.trim();
        if content.is_empty() {
            return Err(AppError::Invalid("进展内容不能为空".into()));
        }
        let existing = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("进展记录不存在: {id}")))?;
        let mut active: ActiveModel = existing.into();
        active.content = Set(content.to_string());
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(to_dto(&updated))
    }

    /// 删除进展
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let res = Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("进展记录不存在: {id}")));
        }
        Ok(())
    }
}

fn to_dto(m: &Model) -> TaskProgressLog {
    TaskProgressLog {
        id: m.id.clone(),
        task_id: m.task_id.clone(),
        content: m.content.clone(),
        progress: m.progress,
        created_at: m.created_at.clone(),
        updated_at: m.updated_at.clone(),
    }
}

#[cfg(test)]
#[path = "task_progress_service_tests.rs"]
mod tests;
