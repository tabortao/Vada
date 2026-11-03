//! 任务评论服务（v2.30.0）
//!
//! 职责：
//! - 列出任务的全部评论（按创建时间升序，符合阅读顺序）
//! - 新建评论（内容去除首尾空白后不得为空；任务须存在且未软删除）
//! - 删除评论

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::task::{Column as TaskCol, Entity as TaskEntity};
use crate::db::entities::task_comment::{
    ActiveModel, Column, Entity, Model,
};
use crate::db::models::task_comment::{TaskComment, TaskCommentInput};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 任务评论服务
#[derive(Clone)]
pub struct TaskCommentService {
    db: Arc<DatabaseConnection>,
}

impl TaskCommentService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出任务的全部评论（旧 → 新）
    pub async fn list(&self, task_id: &str) -> CmdResult<Vec<TaskComment>> {
        let rows = Entity::find()
            .filter(Column::TaskId.eq(task_id.to_string()))
            .order_by_asc(Column::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.iter().map(to_dto).collect())
    }

    /// 新建评论
    pub async fn create(&self, input: TaskCommentInput) -> CmdResult<TaskComment> {
        let content = input.content.trim();
        if content.is_empty() {
            return Err(AppError::Invalid("评论内容不能为空".into()));
        }
        let task_exists = TaskEntity::find_by_id(input.task_id.clone())
            .filter(TaskCol::DeletedAt.is_null())
            .one(self.db.as_ref())
            .await?
            .is_some();
        if !task_exists {
            return Err(AppError::NotFound(format!("任务不存在: {}", input.task_id)));
        }

        let inserted = ActiveModel {
            id: Set(new_uuid()),
            task_id: Set(input.task_id),
            content: Set(content.to_string()),
            created_at: Set(now_iso()),
        }
        .insert(self.db.as_ref())
        .await?;
        Ok(to_dto(&inserted))
    }

    /// 删除评论
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let res = Entity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("评论不存在: {id}")));
        }
        Ok(())
    }
}

fn to_dto(m: &Model) -> TaskComment {
    TaskComment {
        id: m.id.clone(),
        task_id: m.task_id.clone(),
        content: m.content.clone(),
        created_at: m.created_at.clone(),
    }
}

#[cfg(test)]
#[path = "task_comment_service_tests.rs"]
mod tests;
