//! 任务提醒服务（SeaORM 异步）
//!
//! 职责：
//! - 设置/查询/删除提醒
//! - 检查到期提醒（供后台轮询使用）
//! - 稍后提醒（更新 remind_at）

use std::sync::Arc;

use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter, Set,
};

use crate::db::entities::task_reminder::{
    ActiveModel as ReminderActive, Column as ReminderColumn, Entity as ReminderEntity,
    Model as ReminderModel,
};
use crate::db::entities::task::{Column as TaskColumn, Entity as TaskEntity};
use crate::db::models::reminder::{
    DueReminder, ReminderInput, ReminderSnoozeInput, TaskReminder,
};
use crate::utils::error::CmdResult;
use crate::utils::id::{new_uuid, now_iso};

/// 任务提醒服务
#[derive(Clone)]
pub struct ReminderService {
    db: Arc<DatabaseConnection>,
}

impl ReminderService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 设置提醒（upsert：已存在则更新 remind_at，不存在则新建）
    pub async fn set(&self, input: ReminderInput) -> CmdResult<TaskReminder> {
        let existing = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(&input.task_id))
            .one(self.db.as_ref())
            .await?;

        if let Some(model) = existing {
            // 更新已有提醒
            let mut active: ReminderActive = model.into_active_model();
            active.remind_at = Set(input.remind_at.clone());
            active.updated_at = Set(now_iso());
            let updated = active.update(self.db.as_ref()).await?;
            Ok(model_to_dto(&updated))
        } else {
            // 新建提醒
            let now = now_iso();
            let model = ReminderModel {
                id: new_uuid(),
                task_id: input.task_id.clone(),
                remind_at: input.remind_at,
                created_at: now.clone(),
                updated_at: now,
            };
            let active: ReminderActive = model.into_active_model();
            let inserted = active.insert(self.db.as_ref()).await?;
            Ok(model_to_dto(&inserted))
        }
    }

    /// 获取任务的提醒
    pub async fn get(&self, task_id: &str) -> CmdResult<Option<TaskReminder>> {
        let model = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(task_id))
            .one(self.db.as_ref())
            .await?;
        Ok(model.as_ref().map(model_to_dto))
    }

    /// 删除提醒
    pub async fn remove(&self, task_id: &str) -> CmdResult<()> {
        let model = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(task_id))
            .one(self.db.as_ref())
            .await?;
        if let Some(m) = model {
            let active: ReminderActive = m.into_active_model();
            active.delete(self.db.as_ref()).await?;
        }
        Ok(())
    }

    /// 检查到期提醒（remind_at <= now）
    ///
    /// JOIN tasks 表获取 task_title，返回需要触发的提醒列表。
    /// 注意：仅返回 status 为 todo/doing 的任务（已完成/已取消的不提醒）。
    pub async fn check_due(&self) -> CmdResult<Vec<DueReminder>> {
        let now = now_iso();
        let reminders = ReminderEntity::find()
            .filter(ReminderColumn::RemindAt.lte(&now))
            .all(self.db.as_ref())
            .await?;

        let mut result = Vec::new();
        for r in reminders {
            // 查询关联任务
            let task = TaskEntity::find()
                .filter(TaskColumn::Id.eq(&r.task_id))
                .one(self.db.as_ref())
                .await?;
            if let Some(task) = task {
                // 只提醒活跃任务（todo / doing）
                if task.status == "todo" || task.status == "doing" {
                    result.push(DueReminder {
                        task_id: r.task_id.clone(),
                        task_title: task.title.clone(),
                        remind_at: r.remind_at.clone(),
                    });
                }
            }
        }

        // 触发后删除已到期的提醒（避免重复提醒）
        for d in &result {
            self.remove(&d.task_id).await.ok();
        }

        Ok(result)
    }

    /// 稍后提醒（更新 remind_at = now + delay_minutes；若提醒已被 check_due 删除则新建）
    pub async fn snooze(&self, input: ReminderSnoozeInput) -> CmdResult<TaskReminder> {
        let new_remind_at = Utc::now()
            .checked_add_signed(chrono::Duration::minutes(input.delay_minutes as i64))
            .map(|t| t.to_rfc3339())
            .unwrap_or_else(now_iso);

        let existing = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(&input.task_id))
            .one(self.db.as_ref())
            .await?;

        if let Some(model) = existing {
            // 更新已有提醒
            let mut active: ReminderActive = model.into_active_model();
            active.remind_at = Set(new_remind_at);
            active.updated_at = Set(now_iso());
            let updated = active.update(self.db.as_ref()).await?;
            Ok(model_to_dto(&updated))
        } else {
            // check_due 已删除旧提醒，新建一个
            let now = now_iso();
            let model = ReminderModel {
                id: new_uuid(),
                task_id: input.task_id.clone(),
                remind_at: new_remind_at,
                created_at: now.clone(),
                updated_at: now,
            };
            let active: ReminderActive = model.into_active_model();
            let inserted = active.insert(self.db.as_ref()).await?;
            Ok(model_to_dto(&inserted))
        }
    }
}

/// Entity → DTO 转换
fn model_to_dto(m: &ReminderModel) -> TaskReminder {
    TaskReminder {
        id: m.id.clone(),
        task_id: m.task_id.clone(),
        remind_at: m.remind_at.clone(),
        created_at: m.created_at.clone(),
        updated_at: m.updated_at.clone(),
    }
}