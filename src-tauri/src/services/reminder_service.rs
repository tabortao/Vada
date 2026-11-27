//! 任务提醒服务（SeaORM 异步）
//!
//! 职责：
//! - 设置/查询/删除提醒（支持任务级和子任务级）
//! - 检查到期提醒（供后台轮询使用）
//! - 稍后提醒（更新 remind_at）

use std::sync::Arc;

use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter, Set,
};

use crate::db::entities::sub_task::Entity as SubEntity;
use crate::db::entities::task::{Column as TaskColumn, Entity as TaskEntity};
use crate::db::entities::task_reminder::{
    ActiveModel as ReminderActive, Column as ReminderColumn, Entity as ReminderEntity,
    Model as ReminderModel,
};
use crate::db::entities::task_status::{Column as TaskStatusColumn, Entity as TaskStatusEntity};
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
    ///
    /// 匹配规则：
    /// - `sub_task_id` 有值时：匹配 `task_id` + `sub_task_id`
    /// - `sub_task_id` 为 `None` 时：匹配 `task_id` 且 `sub_task_id IS NULL`（任务级提醒）
    pub async fn set(&self, input: ReminderInput) -> CmdResult<TaskReminder> {
        let sub_id = input.sub_task_id.clone();

        // 查找已有提醒：按 task_id + sub_task_id 匹配
        let mut q = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(&input.task_id));
        if let Some(ref sid) = sub_id {
            q = q.filter(ReminderColumn::SubTaskId.eq(sid.clone()));
        } else {
            q = q.filter(ReminderColumn::SubTaskId.is_null());
        }
        let existing = q.one(self.db.as_ref()).await?;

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
                sub_task_id: sub_id,
                created_at: now.clone(),
                updated_at: now,
            };
            let active: ReminderActive = model.into_active_model();
            let inserted = active.insert(self.db.as_ref()).await?;
            Ok(model_to_dto(&inserted))
        }
    }

    /// 获取提醒
    ///
    /// - `sub_task_id` 有值时：查询子任务提醒
    /// - `sub_task_id` 为 `None` 时：查询任务级提醒（`sub_task_id IS NULL`）
    pub async fn get(&self, task_id: &str, sub_task_id: Option<&str>) -> CmdResult<Option<TaskReminder>> {
        let mut q = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(task_id));
        if let Some(sid) = sub_task_id {
            q = q.filter(ReminderColumn::SubTaskId.eq(sid));
        } else {
            q = q.filter(ReminderColumn::SubTaskId.is_null());
        }
        let model = q.one(self.db.as_ref()).await?;
        Ok(model.as_ref().map(model_to_dto))
    }

    /// 删除提醒
    ///
    /// - `sub_task_id` 有值时：删除子任务提醒
    /// - `sub_task_id` 为 `None` 时：删除任务级提醒
    pub async fn remove(&self, task_id: &str, sub_task_id: Option<&str>) -> CmdResult<()> {
        let mut q = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(task_id));
        if let Some(sid) = sub_task_id {
            q = q.filter(ReminderColumn::SubTaskId.eq(sid));
        } else {
            q = q.filter(ReminderColumn::SubTaskId.is_null());
        }
        let model = q.one(self.db.as_ref()).await?;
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
        // T-3126：轮询每 30s 执行一次，过程日志降到 DEBUG（避免刷屏与日志膨胀）
        tracing::debug!(
            now_iso = %now.format(&Rfc3339).unwrap_or_default(),
            "check_due: 开始检查到期提醒"
        );

        let reminders = ReminderEntity::find()
            .all(self.db.as_ref())
            .await?;

        tracing::debug!(count = reminders.len(), "check_due: 找到提醒记录");

        let mut result = Vec::new();
        for r in &reminders {
            // 尝试多种解析方式
            let parsed = parse_remind_at(&r.remind_at);
            let is_due = parsed.map(|t| t <= now).unwrap_or(false);

            tracing::debug!(
                task_id = %r.task_id,
                sub_task_id = ?r.sub_task_id,
                remind_at = %r.remind_at,
                parsed = ?parsed.as_ref().map(|t| t.to_string()),
                is_due,
                "check_due: 检查提醒"
            );

            if !is_due {
                continue;
            }

            // 子任务提醒：查询子任务标题
            let mut sub_task_title: Option<String> = None;
            if let Some(ref sid) = r.sub_task_id {
                let sub = SubEntity::find_by_id(sid.clone())
                    .one(self.db.as_ref())
                    .await?;
                if let Some(sub) = sub {
                    sub_task_title = Some(sub.title.clone());
                } else {
                    // 子任务已删除，跳过此提醒
                    tracing::debug!(
                        sub_task_id = %sid,
                        "check_due: 子任务已删除，跳过提醒"
                    );
                    continue;
                }
            }

            let task = TaskEntity::find()
                .filter(TaskColumn::Id.eq(&r.task_id))
                .one(self.db.as_ref())
                .await?;
            if let Some(task) = task {
                // T-1071 v2.6.20：用 task_statuses.kind 判断"是否进行中类"
                // 老逻辑：status == "todo" || status == "doing"
                // 新逻辑：查 task_statuses.kind = 'active'（兼容 5 种默认 + 用户自定义 active 状态）
                let status = TaskStatusEntity::find()
                    .filter(TaskStatusColumn::Value.eq(task.status.clone()))
                    .one(self.db.as_ref())
                    .await?;
                let kind = status.as_ref().map(|s| s.kind.as_str()).unwrap_or("");
                if kind == "active" {
                    // v2.6.4 / 任务 41-18：app_icon_data_url 由 reminder.rs 弹窗构建时填充
                    // （编译期嵌入的 32x32.png base64），service 层不持有图标数据
                    result.push(DueReminder {
                        task_id: r.task_id.clone(),
                        task_title: task.title.clone(),
                        remind_at: r.remind_at.clone(),
                        sub_task_id: r.sub_task_id.clone(),
                        sub_task_title,
                        app_icon_data_url: String::new(),
                    });
                } else {
                    tracing::debug!(
                        task_id = %r.task_id,
                        status = %task.status,
                        kind = %kind,
                        "check_due: 任务状态非 active 类，跳过"
                    );
                }
            }
        }

        // 有到期提醒时保留一条 INFO（便于用户排障），常态（0 条）只写 DEBUG
        if result.is_empty() {
            tracing::debug!("check_due: 无到期提醒");
        } else {
            tracing::info!(due_count = result.len(), "check_due: 到期提醒数");
        }

        // 触发后删除已到期的提醒（避免重复提醒）
        for d in &result {
            self.remove(&d.task_id, d.sub_task_id.as_deref()).await.ok();
        }

        Ok(result)
    }

    /// 稍后提醒（更新 remind_at = now + delay_minutes；若提醒已被 check_due 删除则新建）
    pub async fn snooze(&self, input: ReminderSnoozeInput) -> CmdResult<TaskReminder> {
        let sub_id = input.sub_task_id.clone();
        let new_remind_at = Utc::now()
            .checked_add_signed(chrono::Duration::minutes(input.delay_minutes as i64))
            .map(|t| t.to_rfc3339())
            .unwrap_or_else(now_iso);

        let mut q = ReminderEntity::find()
            .filter(ReminderColumn::TaskId.eq(&input.task_id));
        if let Some(ref sid) = sub_id {
            q = q.filter(ReminderColumn::SubTaskId.eq(sid.clone()));
        } else {
            q = q.filter(ReminderColumn::SubTaskId.is_null());
        }
        let existing = q.one(self.db.as_ref()).await?;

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
                sub_task_id: sub_id,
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
        sub_task_id: m.sub_task_id.clone(),
        created_at: m.created_at.clone(),
        updated_at: m.updated_at.clone(),
    }
}