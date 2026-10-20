//! 子任务服务（SeaORM 异步）
//!
//! 职责：
//! - 创建/查询/更新/删除子任务
//! - 切换完成状态

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set,
};

use crate::db::entities::sub_task::{
    ActiveModel, Column, Entity, Model,
};
use crate::db::models::sub_task::{SubTask, SubTaskInput, SubTaskUpdate};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 子任务服务
#[derive(Clone)]
pub struct SubTaskService {
    db: Arc<DatabaseConnection>,
}

impl SubTaskService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 创建子任务
    ///
    /// sort_order = 当前最大 sort_order + 1
    pub async fn create(&self, input: SubTaskInput) -> CmdResult<SubTask> {
        // 计算下一个 sort_order
        let max_order = Entity::find()
            .filter(Column::TaskId.eq(&input.task_id))
            .order_by_desc(Column::SortOrder)
            .one(self.db.as_ref())
            .await?
            .map(|m| m.sort_order)
            .unwrap_or(-1);
        let next_order = max_order + 1;

        let now = now_iso();
        let model = Model {
            id: new_uuid(),
            task_id: input.task_id.clone(),
            title: input.title,
            is_completed: 0,
            sort_order: next_order,
            created_at: now.clone(),
            updated_at: now,
        };
        let active: ActiveModel = model.into_active_model();
        let inserted = active.insert(self.db.as_ref()).await?;
        Ok(model_to_dto(&inserted))
    }

    /// 列出任务的所有子任务（按 sort_order 升序）
    pub async fn list(&self, task_id: &str) -> CmdResult<Vec<SubTask>> {
        let rows = Entity::find()
            .filter(Column::TaskId.eq(task_id))
            .order_by_asc(Column::SortOrder)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.iter().map(model_to_dto).collect())
    }

    /// 更新子任务（标题）
    pub async fn update(&self, id: &str, input: SubTaskUpdate) -> CmdResult<SubTask> {
        let model = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("子任务不存在: {id}")))?;
        let mut active: ActiveModel = model.into_active_model();
        if let Some(title) = input.title {
            active.title = Set(title);
        }
        if let Some(is_completed) = input.is_completed {
            active.is_completed = Set(if is_completed { 1 } else { 0 });
        }
        if let Some(sort_order) = input.sort_order {
            active.sort_order = Set(sort_order);
        }
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(model_to_dto(&updated))
    }

    /// 切换完成状态（toggle）
    pub async fn toggle_complete(&self, id: &str) -> CmdResult<SubTask> {
        let model = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("子任务不存在: {id}")))?;
        let new_val = if model.is_completed == 0 { 1 } else { 0 };
        let mut active: ActiveModel = model.into_active_model();
        active.is_completed = Set(new_val);
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(model_to_dto(&updated))
    }

    /// 删除子任务
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let model = Entity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("子任务不存在: {id}")))?;
        let active: ActiveModel = model.into_active_model();
        active.delete(self.db.as_ref()).await?;
        Ok(())
    }
}

/// Entity → DTO 转换
fn model_to_dto(m: &Model) -> SubTask {
    SubTask {
        id: m.id.clone(),
        task_id: m.task_id.clone(),
        title: m.title.clone(),
        is_completed: m.is_completed != 0,
        sort_order: m.sort_order,
        created_at: m.created_at.clone(),
        updated_at: m.updated_at.clone(),
    }
}