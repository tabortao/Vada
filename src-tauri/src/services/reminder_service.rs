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
    /// 使用 OffsetDateTime 解析 remind_at 进行精确时间比较。
    /// 兼容多种 ISO-8601 格式：
    /// - JS toISOString("2026-07-12T06:09:00.000Z")
    /// - Rust chrono::to_rfc3339("2026-07-12T06:09:00+00:00")
    /// - Rust now_iso("2026-07-12T06:09:00.123456789Z")
    pub async fn check_due(&self) -> CmdResult<Vec<DueReminder>> {
        use time::OffsetDateTime;
        use time::format_description::well_known::Rfc3339;

        let now = OffsetDateTime::now_utc();
        tracing::info!(
            now_iso = %now.format(&Rfc3339).unwrap_or_default(),
            "check_due: 开始检查到期提醒"
        );

        let reminders = ReminderEntity::find()
            .all(self.db.as_ref())
            .await?;

        tracing::info!(count = reminders.len(), "check_due: 找到提醒记录");

        let mut result = Vec::new();
        for r in &reminders {
            // 尝试多种解析方式
            let parsed = parse_remind_at(&r.remind_at);
            let is_due = parsed.map(|t| t <= now).unwrap_or(false);

            tracing::info!(
                task_id = %r.task_id,
                remind_at = %r.remind_at,
                parsed = ?parsed.as_ref().map(|t| t.to_string()),
                is_due,
                "check_due: 检查提醒"
            );

            if !is_due {
                continue;
            }

            let task = TaskEntity::find()
                .filter(TaskColumn::Id.eq(&r.task_id))
                .one(self.db.as_ref())
                .await?;
            if let Some(task) = task {
                if task.status == "todo" || task.status == "doing" {
                    result.push(DueReminder {
                        task_id: r.task_id.clone(),
                        task_title: task.title.clone(),
                        remind_at: r.remind_at.clone(),
                    });
                } else {
                    tracing::info!(
                        task_id = %r.task_id,
                        status = %task.status,
                        "check_due: 任务状态非待办/进行中，跳过"
                    );
                }
            }
        }

        tracing::info!(due_count = result.len(), "check_due: 到期提醒数");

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

/// 解析 remind_at 字符串为 OffsetDateTime
///
/// 兼容多种 ISO-8601 格式：
/// - `2026-07-12T06:09:00.000Z`（JS toISOString）
/// - `2026-07-12T06:09:00+00:00`（chrono to_rfc3339）
/// - `2026-07-12T06:09:00.123456789Z`（time Rfc3339 format）
/// - `2026-07-12T06:09:00Z`（无毫秒）
fn parse_remind_at(s: &str) -> Option<time::OffsetDateTime> {
    use time::format_description::well_known::Rfc3339;

    // 方式 1：标准 Rfc3339 解析（支持 Z 和 +00:00）
    if let Ok(t) = time::OffsetDateTime::parse(s, &Rfc3339) {
        return Some(t);
    }

    // 方式 2：尝试将 Z 替换为 +00:00 后解析
    let alt = s.trim_end_matches('Z').to_string() + "+00:00";
    if let Ok(t) = time::OffsetDateTime::parse(&alt, &Rfc3339) {
        return Some(t);
    }

    // 方式 3：去掉毫秒部分再解析（如 "2026-07-12T06:09:00.000Z" → "2026-07-12T06:09:00Z"）
    // 手动构造不含毫秒的格式
    if let Some(dot_pos) = s.find('.') {
        let without_ms = if let Some(z_pos) = s.find('Z') {
            format!("{}{}", &s[..dot_pos], &s[z_pos..])
        } else if let Some(plus_pos) = s[dot_pos..].find('+') {
            format!("{}{}", &s[..dot_pos], &s[dot_pos + plus_pos..])
        } else {
            return None;
        };
        if let Ok(t) = time::OffsetDateTime::parse(&without_ms, &Rfc3339) {
            return Some(t);
        }
    }

    tracing::warn!(remind_at = %s, "parse_remind_at: 所有解析方式均失败");
    None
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