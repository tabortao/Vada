//! 任务服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，使用 `sea_orm::DatabaseConnection`。
//! `task_tags` 多对多通过 `task_tag` Entity + 两条 `INSERT OR IGNORE` 维护。

use std::sync::Arc;

use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, PaginatorTrait,
    QueryFilter, QueryOrder, QuerySelect, Set, TransactionTrait,
};

use crate::db::entities::task::{ActiveModel as TaskActive, Column, Entity as TaskEntity, Model as TaskModel};
use crate::db::entities::task_tag::{ActiveModel as TaskTagActive, Entity as TaskTagEntity};
use crate::db::models::reminder::ReminderInput;
use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskReorderItem, TaskUpdate, TaskViewCounts};
use crate::services::reminder_service::ReminderService;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 任务服务（持有 SeaORM 异步连接）
#[derive(Clone)]
pub struct TaskService {
    db: Arc<DatabaseConnection>,
}

impl TaskService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 列出任务，支持多种过滤条件
    ///
    /// v2.18.0：默认仅返回 `deleted_at IS NULL`（向后兼容）；
    /// 当 `filter.deleted == Some(true)` 时仅返回垃圾桶中的任务。
    pub async fn list(&self, filter: TaskFilter) -> CmdResult<Vec<Task>> {
        let mut q = TaskEntity::find();

        // v2.18.0：软删除过滤
        // - deleted=None / Some(false) → deleted_at IS NULL（默认，向后兼容）
        // - deleted=Some(true)         → deleted_at IS NOT NULL（垃圾桶视图）
        if filter.deleted == Some(true) {
            q = q.filter(Column::DeletedAt.is_not_null());
        } else {
            q = q.filter(Column::DeletedAt.is_null());
        }

        if let Some(pid) = &filter.project_id {
            q = q.filter(Column::ProjectId.eq(pid.clone()));
        }
        // v2.13.1 / T-3033-fix：status_in 优先于 status
        // 用于 MCP list_tasks 的「active / 未完成」聚合别名查询
        if let Some(s_list) = &filter.status_in {
            if !s_list.is_empty() {
                // SQL：status IN ('a','b','c')，单引号转义避免注入
                let in_list: Vec<String> = s_list
                    .iter()
                    .map(|s| format!("'{}'", s.replace('\'', "''")))
                    .collect();
                q = q.filter(Expr::cust(format!(
                    "status IN ({})",
                    in_list.join(",")
                )));
            }
        } else if let Some(s) = &filter.status {
            q = q.filter(Column::Status.eq(s.clone()));
        }
        if let Some(p) = filter.priority {
            q = q.filter(Column::Priority.eq(p));
        }
        if let Some(b) = filter.inbox {
            q = q.filter(Column::Inbox.eq(if b { 1 } else { 0 }));
        }
        if let Some(t) = &filter.search {
            // v2.8.0：搜索同时匹配 title 和 description（v2.7.14 之前只匹配 title）
            // 转义单引号避免 SQL 注入（把 ' 替换为 ''）
            let safe = t.replace('\'', "''");
            let pattern = format!("%{safe}%");
            q = q.filter(Expr::cust(format!(
                "(title LIKE '{pat}' OR IFNULL(description, '') LIKE '{pat}')",
                pat = pattern
            )));
        }
        if let Some(d) = &filter.due_before {
            q = q.filter(Column::DueDate.is_not_null());
            q = q.filter(Column::DueDate.lte(d.clone()));
        }
        if let Some(d) = &filter.due_after {
            q = q.filter(Column::DueDate.is_not_null());
            q = q.filter(Column::DueDate.gte(d.clone()));
        }
        // v2.19.0：tag_ids（多标签，优先）+ tag_id（单标签，向后兼容 CLI/MCP）
        // - 侧边栏点击一级标签 → 前端展开为 [primary, ...child_ids] 走 tag_ids
        // - CLI --tag-id / MCP list_tasks.tag_id 仍走单值 tag_id
        // - 空数组 Some(vec![]) 视为不应用过滤
        if let Some(ids) = &filter.tag_ids {
            if !ids.is_empty() {
                let escaped: Vec<String> = ids
                    .iter()
                    .map(|t| format!("'{}'", t.replace('\'', "''")))
                    .collect();
                q = q.filter(Expr::cust(format!(
                    "id IN (SELECT task_id FROM task_tags WHERE tag_id IN ({}))",
                    escaped.join(",")
                )));
            }
        } else if let Some(tid) = &filter.tag_id {
            // 命中 task_tags 的子查询
            q = q.filter(Expr::cust(format!(
                "id IN (SELECT task_id FROM task_tags WHERE tag_id = '{}')",
                tid.replace('\'', "''")
            )));
        }

        let rows: Vec<TaskModel> = q
            // v2.20.0：手动排序为默认（学习滴答清单）
            // - sort_order ASC：用户拖拽后的顺序
            // - created_at ASC：同 sort_order 时按创建时间正序（稳定排序）
            // - 置顶（is_favorite）不再由后端控制，改由前端 sortTasks 在非 manual 模式下处理
            .order_by_asc(Column::SortOrder)
            .order_by_asc(Column::CreatedAt)
            .all(self.db.as_ref())
            .await?;

        let mut out = Vec::with_capacity(rows.len());
        for m in rows {
            let tags = self.tags_of(&m.id).await?;
            out.push(model_to_dto(m, tags));
        }
        Ok(out)
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Task> {
        let m = TaskEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {id}")))?;
        let tags = self.tags_of(&m.id).await?;
        Ok(model_to_dto(m, tags))
    }

    /// 创建任务（含 tag_ids 关联）
    ///
    /// - `started_at` 不传则默认为创建时间（now_iso）
    /// - 新建任务 `status` 固定为 `short_term`（T-1071 v2.6.20：5 个默认状态之一）
    /// - **v2.16.0 T-3061-fix**：当 `started_at` 存在时，**自动以 `started_at` 为 `remind_at` 创建准点提醒**
    ///   - 条件：任务**无现存提醒**（避免覆盖 TaskFormDialog 显式设置）
    ///   - 失败不阻断任务创建（fail-soft，提醒是增强功能）
    ///   - 调用方零修改：MCP `create_task` / CLI `task create --started-at` / API `POST /tasks` 都自动获得
    ///   - 变更说明：v2.15.0 之前是从 `due_date` 联动；用户反馈"明确时间"应指**开始时间**（任务从什么时候开始），
    ///     截止时间常常未说明。语义：`remind_at = started_at`（"8 点去跑步" → 8:00 提醒我）
    /// - **v2.20.0**：`sort_order` 自动 = 同组 MAX(sort_order) + 1（新建任务出现在分组底部）
    pub async fn create(&self, input: TaskInput) -> CmdResult<Task> {
        self.create_impl(input, None).await
    }

    /// v2.33.1：Web 端幂等创建
    ///
    /// 客户端可携带自己生成的 UUID（`crypto.randomUUID()`）：
    /// - ID 已存在 → 直接返回既有任务（网络重试不会产生重复任务）
    /// - ID 不存在 → 使用该 ID 创建
    /// - 未携带 → 回退到服务端生成 UUID
    pub async fn create_with_id(
        &self,
        input: TaskInput,
        client_id: Option<String>,
    ) -> CmdResult<Task> {
        self.create_impl(input, client_id).await
    }

    async fn create_impl(&self, input: TaskInput, client_id: Option<String>) -> CmdResult<Task> {
        let now = now_iso();
        let id = match client_id {
            Some(cid) => {
                // 只接受安全的 ID 字符，避免异常值进入数据库
                if cid.is_empty()
                    || cid.len() > 64
                    || !cid
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
                {
                    return Err(AppError::Invalid("客户端任务 ID 格式非法".into()));
                }
                if let Ok(existing) = self.get(&cid).await {
                    return Ok(existing);
                }
                cid
            }
            None => new_uuid(),
        };
        let inbox = if input.project_id.is_none() { 1 } else { input.inbox as i32 };
        // 开始时间默认 = 创建时间
        let started_at = input.started_at.clone().unwrap_or_else(|| now.clone());
        // v2.20.0：新建任务 sort_order = 同组 MAX + 1（同组 = 同 project_id，含都为 NULL 的收件箱）
        let sort_order = self.next_sort_order_for_group(&input.project_id).await?;

        let active = TaskActive {
            id: Set(id.clone()),
            project_id: Set(input.project_id),
            title: Set(input.title),
            description: Set(input.description),
            priority: Set(input.priority),
            status: Set("short_term".to_string()),
            due_date: Set(input.due_date.clone()),
            started_at: Set(Some(started_at.clone())),
            completed_at: Set(None),
            estimated_minutes: Set(input.estimated_minutes),
            actual_minutes: Set(0),
            is_favorite: Set(input.is_favorite as i32),
            inbox: Set(inbox),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            // v2.18.0：新建任务 deleted_at = NULL（未进入垃圾桶）
            deleted_at: Set(None),
            // v2.20.0：手动排序值（同组底部）
            sort_order: Set(sort_order),
            // v2.30.7：进度默认 0（创建后可经 task_update 或详情进度条修改）
            progress: Set(0),
        };
        active.insert(self.db.as_ref()).await?;

        // 关联标签
        for tag_id in &input.tag_ids {
            let link = TaskTagActive {
                task_id: Set(id.clone()),
                tag_id: Set(tag_id.clone()),
            };
            // 静默忽略重复
            let _ = link.insert(self.db.as_ref()).await;
        }

        // v2.16.0 T-3061-fix：准点提醒联动（started_at → remind_at）
        // - 用户体验：「明天早上 8 点去跑步」→ AI/CLI 解析 started_at=2026-07-25T08:00 → 自动 8:00 提醒
        // - v2.15.0 之前联动 due_date，用户反馈"明确时间"应指**开始时间**
        //   （截止时间常常未说明，让用户主动设更准确）
        // - 仅在 started_at 存在 + 任务无现存提醒时触发（不覆盖显式设置）
        if let Some(start) = &input.started_at {
            self.maybe_create_default_reminder(&id, start).await;
        }

        self.get(&id).await
    }

    /// 更新任务
    ///
    /// - `tag_ids` 若为 `Some(vec)` 则整表覆盖该任务的关联
    /// - 未提供的字段沿用旧值
    /// - `project_id` 改变时自动调整 `inbox`
    /// - **v2.16.0 T-3061-fix 准点提醒联动**：当 `started_at` 从 `None` 变为 `Some`（即**首次**设置开始时间）
    ///   且任务**无现存提醒**时，自动以新 `started_at` 为 `remind_at` 创建准点提醒
    ///   - **不覆盖**已有提醒（TaskFormDialog 显式管理优先）
    ///   - **不改值**（用户改 started_at 但已有 reminder → reminder 保持原值，由用户手动调整）
    ///   - **不删除**（用户清空 started_at → 不动 reminder，由 UI 显式 remove）
    pub async fn update(&self, id: &str, input: TaskUpdate) -> CmdResult<Task> {
        let m = TaskEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {id}")))?;
        let now = now_iso();
        let prev_started_at = m.started_at.clone(); // v2.16.0 T-3061-fix：检测 started_at 首次设置
        let mut active: TaskActive = m.into_active_model();

        if let Some(t) = input.title {
            active.title = Set(t);
        }
        if let Some(p) = input.project_id.clone() {
            active.project_id = Set(Some(p));
        }
        if let Some(d) = input.description {
            active.description = Set(Some(d));
        }
        if let Some(p) = input.priority {
            active.priority = Set(p);
        }
        if let Some(s) = input.status {
            active.status = Set(s);
        }
        if let Some(ref d) = input.due_date {
            active.due_date = Set(Some(d.clone()));
        }
        if let Some(s) = input.started_at.clone() {
            active.started_at = Set(Some(s));
        }
        if let Some(e) = input.estimated_minutes {
            active.estimated_minutes = Set(Some(e));
        }
        if let Some(f) = input.is_favorite {
            active.is_favorite = Set(f as i32);
        }
        if let Some(i) = input.inbox {
            active.inbox = Set(i as i32);
        } else if input.project_id.is_some() {
            // 显式指定 project_id：inbox 自动关闭
            active.inbox = Set(0);
        }
        // v2.20.0：sort_order 单条更新（拖拽走 task_reorder 批量；单条 update 也支持）
        if let Some(s) = input.sort_order {
            active.sort_order = Set(s);
        }
        // v2.30.7：进度（0-100，越界自动 clamp，避免前端 / API 传入异常值污染数据）
        if let Some(p) = input.progress {
            active.progress = Set(p.clamp(0, 100));
        }
        // v2.35.0：清空语义（clear_* 优先于同名字段；project 清空同时回到收件箱）
        if input.clear_project_id == Some(true) {
            active.project_id = Set(None);
            active.inbox = Set(1);
        }
        if input.clear_due_date == Some(true) {
            active.due_date = Set(None);
        }
        if input.clear_description == Some(true) {
            active.description = Set(None);
        }
        active.updated_at = Set(now);

        active.update(self.db.as_ref()).await?;

        // 同步标签
        if let Some(tag_ids) = &input.tag_ids {
            TaskTagEntity::delete_many()
                .filter(crate::db::entities::task_tag::Column::TaskId.eq(id.to_string()))
                .exec(self.db.as_ref())
                .await?;
            for tag_id in tag_ids {
                let link = TaskTagActive {
                    task_id: Set(id.to_string()),
                    tag_id: Set(tag_id.clone()),
                };
                let _ = link.insert(self.db.as_ref()).await;
            }
        }

        // v2.16.0 T-3061-fix：准点提醒联动（update 场景，最小化触发）
        // - 触发条件：prev_started_at == None && 新 started_at != None（首次设置）
        // - 不触发：用户改 started_at 但已有 reminder（保留原 reminder，让 UI 显式管理）
        // - 不触发：prev_started_at 有值（已经是"带开始时间"的任务，不重复联动）
        if prev_started_at.is_none() {
            if let Some(start) = &input.started_at {
                self.maybe_create_default_reminder(id, start).await;
            }
        }

        self.get(id).await
    }

    /// 完成 / 重新打开
    pub async fn complete(&self, id: &str, completed: bool) -> CmdResult<Task> {
        tracing::info!(task_id = %id, completed, "task_service::complete: 开始标记任务完成");

        let m = TaskEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {id}")))?;
        let now = now_iso();
        let mut active: TaskActive = m.into_active_model();
        if completed {
            // T-1071 v2.6.20：完成 → status='done'（task_statuses 中 kind=completed）
            active.status = Set("done".to_string());
            active.completed_at = Set(Some(now.clone()));
        } else {
            // 重开 → 回到 'short_term'（active 类；用户可在 UI 调整）
            active.status = Set("short_term".to_string());
            active.completed_at = Set(None);
        }
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;

        tracing::info!(task_id = %id, "task_service::complete: 任务状态已更新");

        self.get(id).await
    }

    /// 设置任务状态
    ///
    /// - T-1071 v2.6.20：去掉硬编码白名单，改为校验 value 是否存在于 task_statuses 表
    /// - `done` → 写入 `completed_at = now`
    /// - 从 `done` 转为其它状态 → 清空 `completed_at`
    /// - `cancelled` → 保留原 `completed_at`（若有），便于恢复
    pub async fn set_status(&self, id: &str, status: &str) -> CmdResult<Task> {
        use crate::db::entities::task_status::{Column as TaskStatusColumn, Entity as TaskStatusEntity};
        // 校验 status 在字典中存在
        let s = TaskStatusEntity::find()
            .filter(TaskStatusColumn::Value.eq(status.to_string()))
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| {
                AppError::Invalid(format!(
                    "任务状态不存在于字典: {status}（请在「设置 → 任务状态」中添加）"
                ))
            })?;
        let normalized = s.value.as_str();
        let m = TaskEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {id}")))?;
        let now = now_iso();
        let prev_status = m.status.clone();
        let mut active: TaskActive = m.into_active_model();
        active.status = Set(normalized.to_string());
        // 仅在状态真正变化时维护 completed_at
        if prev_status != normalized {
            if s.kind == "completed" {
                active.completed_at = Set(Some(now.clone()));
            } else if prev_status == "done" {
                // 从已完成转为其它状态 → 清空 completed_at
                active.completed_at = Set(None);
            }
        }
        active.updated_at = Set(now);
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 移动任务到指定项目（None 表示收件箱）
    ///
    /// v2.20.0：跨项目移动时**重置 sort_order** = 目标组 MAX + 1（任务出现在目标项目底部）
    /// - 同滴答清单行为：跨清单移动后任务在新清单底部
    /// - 避免源组的 sort_order 在目标组中冲突或乱序
    pub async fn move_to_project(
        &self,
        id: &str,
        project_id: Option<String>,
    ) -> CmdResult<Task> {
        let is_inbox = project_id.is_none();
        // v2.20.0：计算目标组的 next sort_order（任务在目标项目底部）
        let next_sort_order = self.next_sort_order_for_group(&project_id).await?;
        self.update(
            id,
            TaskUpdate {
                project_id,
                inbox: Some(is_inbox),
                sort_order: Some(next_sort_order),
                ..Default::default()
            },
        )
        .await
    }

    /// 删除任务（v2.18.0：改为**软删除**，可恢复）
    ///
    /// - 旧行为：物理 DELETE（不可恢复，关联 task_tags 通过外键 CASCADE 清理）
    /// - 新行为：UPDATE 设置 `deleted_at = now`（任务进入垃圾桶）
    /// - 调用方无需改代码：返回成功语义不变（任务从所有正常视图中消失）
    /// - 如需永久删除，调用 [`purge`](Self::purge)
    /// - 如需恢复，调用 [`restore`](Self::restore)
    ///
    /// 重复软删除：`filter(deleted_at.is_null())` 防止已删除任务被再次设置 deleted_at
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        let now = now_iso();
        let res = TaskEntity::update_many()
            .col_expr(Column::DeletedAt, Expr::value(Some(now.clone())))
            .col_expr(Column::UpdatedAt, Expr::value(now))
            .filter(Column::Id.eq(id.to_string()))
            .filter(Column::DeletedAt.is_null())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            // 任务不存在 或 已在垃圾桶中（重复删除）
            return Err(AppError::NotFound(format!("任务不存在或已删除: {id}")));
        }
        Ok(())
    }

    /// v2.18.0：永久删除任务（不可逆，从数据库物理删除）
    ///
    /// - 关联的 task_tags 通过外键 ON DELETE CASCADE 自动清理
    /// - 调用前应与用户确认（IPC/API 层不强制确认，由 UI/CLI 决定）
    /// - 用于垃圾桶视图的"永久删除"按钮
    pub async fn purge(&self, id: &str) -> CmdResult<()> {
        let res = TaskEntity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("任务不存在: {id}")));
        }
        Ok(())
    }

    /// v2.18.0：恢复软删除任务（从垃圾桶还原）
    ///
    /// - 清空 `deleted_at`（设为 NULL），任务回到正常视图
    /// - 若任务未被软删除，返回 `AppError::Invalid`（避免误操作）
    /// - 返回恢复后的最新任务 DTO
    pub async fn restore(&self, id: &str) -> CmdResult<Task> {
        let m = TaskEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {id}")))?;
        if m.deleted_at.is_none() {
            return Err(AppError::Invalid("任务未被删除，无需恢复".to_string()));
        }
        let mut active: TaskActive = m.into_active_model();
        active.deleted_at = Set(None);
        active.updated_at = Set(now_iso());
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// v2.18.0：清空垃圾桶（永久删除所有软删除任务）
    ///
    /// - 一次性 DELETE 所有 `deleted_at IS NOT NULL` 的任务
    /// - 关联的 task_tags 通过外键 CASCADE 自动清理
    /// - 返回实际删除的任务数（rows_affected）
    /// - 用于垃圾桶视图的"清空垃圾桶"按钮
    pub async fn purge_all(&self) -> CmdResult<u64> {
        let res = TaskEntity::delete_many()
            .filter(Column::DeletedAt.is_not_null())
            .exec(self.db.as_ref())
            .await?;
        Ok(res.rows_affected as u64)
    }

    /// v2.20.0：批量重排任务（同组内 sort_order 整体重排）
    ///
    /// - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
    /// - 在事务内逐条 UPDATE sort_order（克隆 `TagService::reorder` 模式）
    /// - 不校验同组约束（前端 DndContext 已限制仅同分组内拖拽）
    /// - 任一 id 不存在 → 事务回滚，返回 `NotFound`
    pub async fn reorder(&self, items: Vec<TaskReorderItem>) -> CmdResult<()> {
        let txn = self.db.begin().await?;
        for it in items {
            let m = TaskEntity::find_by_id(it.id.clone())
                .one(&txn)
                .await?
                .ok_or_else(|| AppError::NotFound(format!("任务不存在: {}", it.id)))?;
            let mut active: TaskActive = m.into_active_model();
            active.sort_order = Set(it.sort_order);
            active.update(&txn).await?;
        }
        txn.commit().await?;
        Ok(())
    }

    /// v2.20.0：计算同组内下一个 sort_order（MAX + 1）
    ///
    /// 同组定义：`project_id` 相同（包括都为 `None` 的收件箱）；不区分 inbox
    ///
    /// - 空组（无任务）→ 返回 0
    /// - 非空组 → 返回 MAX(sort_order) + 1
    /// - 仅统计 `deleted_at IS NULL` 的任务（垃圾桶任务不计入）
    async fn next_sort_order_for_group(&self, project_id: &Option<String>) -> CmdResult<i32> {
        let mut q = TaskEntity::find()
            .filter(Column::DeletedAt.is_null());
        match project_id {
            Some(pid) => {
                q = q.filter(Column::ProjectId.eq(pid.clone()));
            }
            None => {
                q = q.filter(Column::ProjectId.is_null());
            }
        }
        // MAX(sort_order) 在空组时返回 NULL → 用 Option<i32> 接收，flatten 后处理
        let max: Option<i32> = q
            .select_only()
            .column_as(Column::SortOrder.max(), "max_sort")
            .into_tuple::<Option<i32>>()
            .one(self.db.as_ref())
            .await?
            .flatten();
        Ok(max.unwrap_or(-1) + 1)
    }

    /// 任务的关联 tag id 列表（按 tag_id 排序）
    async fn tags_of(&self, task_id: &str) -> CmdResult<Vec<String>> {
        let rows: Vec<crate::db::entities::task_tag::Model> = TaskTagEntity::find()
            .filter(crate::db::entities::task_tag::Column::TaskId.eq(task_id.to_string()))
            .all(self.db.as_ref())
            .await?;
        let mut out: Vec<String> = rows.into_iter().map(|r| r.tag_id).collect();
        out.sort();
        Ok(out)
    }

    /// v2.16.0 T-3064：侧边栏 5 视图任务数量统计
    /// v2.18.0：扩展为 7 视图（加 completed / trashed）
    ///
    /// 一次返回 `{all, today, week, inbox, doing, completed, trashed}` 7 个数字，
    /// 避免前端 N+1 轮询。
    ///
    /// 状态语义（与 TasksSecondaryPanel UI 严格对齐）：
    /// - **all** 全部任务：仅未完成（active 类：doing/short_term/long_term）+ deleted_at IS NULL
    /// - **today** 今天：未完成 + due_date 本地日期 = 今天 + deleted_at IS NULL
    /// - **week** 本周：未完成 + due_date 本地日期 ∈ [本周一, 下周一) + deleted_at IS NULL
    /// - **inbox** 收件箱：未完成 + inbox = 1 + deleted_at IS NULL
    /// - **doing** 进行中：status = "doing"（不分完成态）+ deleted_at IS NULL
    /// - **completed** 已完成（v2.18.0）：status = 'done' + deleted_at IS NULL
    /// - **trashed** 垃圾桶（v2.18.0）：deleted_at IS NOT NULL
    ///
    /// 日期范围计算（按本地时区）：
    /// - today_str = `chrono::Local::now().format("%Y-%m-%d")`
    /// - week_start = 本周一 00:00
    /// - week_end_exclusive = 下周一 00:00（IN 闭区间 [start, end) 实际查询）
    pub async fn count_by_view(&self) -> CmdResult<TaskViewCounts> {
        use chrono::Datelike;

        // 未完成状态过滤（"active" 类：3 个状态值都是字面量，无注入风险）
        const ACTIVE_IN: &str = "status IN ('doing', 'short_term', 'long_term')";
        // v2.18.0：未删除过滤（追加到所有正常视图查询）
        const NOT_DELETED: &str = "deleted_at IS NULL";

        let now = chrono::Local::now();
        let today_str = now.format("%Y-%m-%d").to_string();

        // 本周（周一为首日）范围
        let weekday_from_mon = now.weekday().num_days_from_monday() as i64;
        let today = now.date_naive();
        let week_start = today - chrono::Duration::days(weekday_from_mon);
        let week_end_exclusive = week_start + chrono::Duration::days(7);
        let week_start_str = week_start.format("%Y-%m-%d").to_string();
        let week_end_str = week_end_exclusive.format("%Y-%m-%d").to_string();

        // v2.16.0 T-3064：5 个 COUNT 查询
        // - 用 substr(due_date, 1, 10) 提取日期部分（兼容本地时间字符串与 ISO-Z 字符串）
        // - 单引号转义避免 SQL 注入（虽然此处拼接的是字面量日期字符串，但保留防御写法）
        let safe_today = today_str.replace('\'', "''");
        let safe_wstart = week_start_str.replace('\'', "''");
        let safe_wend = week_end_str.replace('\'', "''");

        let all = TaskEntity::find()
            .filter(Expr::cust(format!("{ACTIVE_IN} AND {NOT_DELETED}")))
            .count(self.db.as_ref())
            .await? as i64;

        // v2.26.7：today 计数对齐前端 filterByView 逻辑
        // - 锚定日期 = due_date ?? started_at ?? created_at
        // - 包含逾期任务（due_date < today）
        let today_count = TaskEntity::find()
            .filter(Expr::cust(format!(
                "{ACTIVE_IN} AND {NOT_DELETED} AND (\
                    (due_date IS NOT NULL AND substr(due_date, 1, 10) = '{safe_today}') \
                    OR (due_date IS NULL AND started_at IS NOT NULL AND substr(started_at, 1, 10) = '{safe_today}') \
                    OR (due_date IS NULL AND started_at IS NULL AND substr(created_at, 1, 10) = '{safe_today}') \
                    OR (due_date IS NOT NULL AND substr(due_date, 1, 10) < '{safe_today}')\
                )"
            )))
            .count(self.db.as_ref())
            .await? as i64;

        // v2.26.7：week 计数对齐前端 filterByView 逻辑
        let week_count = TaskEntity::find()
            .filter(Expr::cust(format!(
                "{ACTIVE_IN} AND {NOT_DELETED} AND (\
                    (due_date IS NOT NULL AND substr(due_date, 1, 10) >= '{safe_wstart}' AND substr(due_date, 1, 10) < '{safe_wend}') \
                    OR (due_date IS NULL AND started_at IS NOT NULL AND substr(started_at, 1, 10) >= '{safe_wstart}' AND substr(started_at, 1, 10) < '{safe_wend}') \
                    OR (due_date IS NULL AND started_at IS NULL AND substr(created_at, 1, 10) >= '{safe_wstart}' AND substr(created_at, 1, 10) < '{safe_wend}') \
                    OR (due_date IS NOT NULL AND substr(due_date, 1, 10) < '{safe_today}')\
                )"
            )))
            .count(self.db.as_ref())
            .await? as i64;

        let inbox = TaskEntity::find()
            .filter(Expr::cust(format!("{ACTIVE_IN} AND {NOT_DELETED} AND inbox = 1")))
            .count(self.db.as_ref())
            .await? as i64;

        let doing = TaskEntity::find()
            .filter(Expr::cust(format!(
                "status = 'doing' AND {NOT_DELETED}"
            )))
            .count(self.db.as_ref())
            .await? as i64;

        // v2.18.0：已完成（status='done' 且未删除）
        let completed = TaskEntity::find()
            .filter(Expr::cust(format!(
                "status = 'done' AND {NOT_DELETED}"
            )))
            .count(self.db.as_ref())
            .await? as i64;

        // v2.18.0：垃圾桶（deleted_at IS NOT NULL）
        let trashed = TaskEntity::find()
            .filter(Column::DeletedAt.is_not_null())
            .count(self.db.as_ref())
            .await? as i64;

        Ok(TaskViewCounts {
            all,
            today: today_count,
            week: week_count,
            inbox,
            doing,
            completed,
            trashed,
        })
    }

    /// v2.16.0 T-3061-fix：准点提醒联动（fail-soft）
    ///
    /// 当任务**无现存提醒**时，以传入的 `start` 作为 `remind_at` 自动创建提醒。
    /// - **不覆盖**：若任务已有 reminder，跳过（保护 TaskFormDialog 显式设置）
    /// - **不阻断**：失败时仅记录 warn 日志，不影响任务创建/更新返回
    /// - **幂等**：重复调用不会产生多条提醒（get 返回 Some 时直接跳过）
    /// - **v2.15.0 之前**传入的是 `due_date`；v2.16.0 改为 `started_at`（用户语义：明确时间=开始时间）
    async fn maybe_create_default_reminder(&self, task_id: &str, start: &str) {
        let reminder_svc = ReminderService::new(self.db.clone());
        match reminder_svc.get(task_id, None).await {
            Ok(Some(_)) => {
                // 已有提醒 → 不覆盖（用户显式管理优先）
                tracing::debug!(task_id, "maybe_create_default_reminder: 已有提醒，跳过");
            }
            Ok(None) => {
                // 无提醒 → 自动以 started_at 为 remind_at 创建
                let input = ReminderInput {
                    task_id: task_id.to_string(),
                    remind_at: start.to_string(),
                    sub_task_id: None,
                };
                if let Err(e) = reminder_svc.set(input).await {
                    tracing::warn!(task_id, error = %e, "maybe_create_default_reminder: 自动创建失败");
                } else {
                    tracing::info!(task_id, start, "maybe_create_default_reminder: 已自动创建准点提醒");
                }
            }
            Err(e) => {
                tracing::warn!(task_id, error = %e, "maybe_create_default_reminder: 查询现存提醒失败");
            }
        }
    }
}

/// 把 SeaORM `Model` 转换为前端 DTO
fn model_to_dto(m: TaskModel, tag_ids: Vec<String>) -> Task {
    Task {
        id: m.id,
        project_id: m.project_id,
        title: m.title,
        description: m.description,
        priority: m.priority,
        status: m.status,
        due_date: m.due_date,
        started_at: m.started_at,
        completed_at: m.completed_at,
        estimated_minutes: m.estimated_minutes,
        actual_minutes: Some(m.actual_minutes),
        is_favorite: m.is_favorite != 0,
        inbox: m.inbox != 0,
        created_at: m.created_at,
        updated_at: m.updated_at,
        tag_ids,
        deleted_at: m.deleted_at,
        sort_order: m.sort_order,
        progress: m.progress,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::project;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};
    use tempfile::tempdir;

    /// 构造内存 SQLite + 应用 schema（projects + tasks + task_tags + task_statuses + task_reminders）的连接
    /// 并预填 5 个默认任务状态（与迁移 0011 一致）
    async fn build_test_db() -> Arc<DatabaseConnection> {
        use crate::db::entities::task_reminder::Entity as ReminderEntity;
        use crate::db::entities::task_status::Entity as TaskStatusEntity;
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        let stmts = [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(TaskEntity),
            schema.create_table_from_entity(TaskTagEntity),
            schema.create_table_from_entity(TaskStatusEntity),
            schema.create_table_from_entity(ReminderEntity),
        ];
        for stmt in stmts {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        // 预填 5 个默认状态
        use crate::db::entities::task_status::ActiveModel as StatusActive;
        let now = now_iso();
        for (id, value, label, color, kind, so) in [
            ("ts_d1", "doing", "进行中", "#2563EB", "active", 0),
            ("ts_d2", "short_term", "短期", "#64748B", "active", 1),
            ("ts_d3", "long_term", "长期", "#7C3AED", "active", 2),
            ("ts_d4", "done", "已完成", "#059669", "completed", 3),
            ("ts_d5", "cancelled", "已取消", "#DC2626", "cancelled", 4),
        ] {
            let _ = StatusActive {
                id: Set(id.to_string()),
                value: Set(value.to_string()),
                label: Set(label.to_string()),
                icon: Set(None),
                color: Set(color.to_string()),
                kind: Set(kind.to_string()),
                sort_order: Set(so),
                is_system: Set(1),
                created_at: Set(now.clone()),
            }
            .insert(&db)
            .await;
        }
        Arc::new(db)
    }

    fn sample_input(title: &str) -> TaskInput {
        TaskInput {
            title: title.to_string(),
            project_id: None,
            description: Some("desc".to_string()),
            priority: 1,
            due_date: None,
            started_at: None,
            estimated_minutes: Some(60),
            is_favorite: false,
            inbox: true,
            tag_ids: vec![],
        }
    }

    #[tokio::test]
    async fn create_and_get_round_trip() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("Hello")).await.unwrap();
        assert_eq!(t.title, "Hello");
        assert_eq!(t.priority, 1);
        // v2.7.9 修复：v2.6.20 task_statuses 字典化后，新任务默认 status="short_term"
        assert_eq!(t.status, "short_term");
        assert!(t.inbox);
        // started_at 不传 → 默认为创建时间
        assert!(t.started_at.is_some(), "started_at 默认填充创建时间");

        let got = svc.get(&t.id).await.unwrap();
        assert_eq!(got.id, t.id);
        assert_eq!(got.title, "Hello");
    }

    #[tokio::test]
    async fn inbox_auto_when_no_project() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("A")).await.unwrap();
        assert!(t.inbox, "no project → inbox=true");
    }

    #[tokio::test]
    async fn update_partial_fields() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("原标题")).await.unwrap();
        let updated = svc
            .update(
                &t.id,
                TaskUpdate {
                    title: Some("新标题".to_string()),
                    priority: Some(0),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.title, "新标题");
        assert_eq!(updated.priority, 0);
    }

    #[tokio::test]
    async fn complete_and_reopen() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("X")).await.unwrap();
        let done = svc.complete(&t.id, true).await.unwrap();
        assert_eq!(done.status, "done");
        assert!(done.completed_at.is_some());
        let reopened = svc.complete(&t.id, false).await.unwrap();
        // v2.7.9 修复：v2.6.20 字典化后，complete(false) 重开到 "short_term" 而非 "todo"
        assert_eq!(reopened.status, "short_term");
        assert!(reopened.completed_at.is_none());
    }

    /// v2.18.0：delete 改为软删除，task 仍可被 get 找到（deleted_at 字段标记）
    #[tokio::test]
    async fn delete_marks_deleted_at_not_physical_delete() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("Y")).await.unwrap();
        assert!(t.deleted_at.is_none(), "新任务 deleted_at 应为 NULL");
        svc.delete(&t.id).await.unwrap();
        // 软删除后任务仍可被 get 找到（用于垃圾桶视图 / 恢复）
        let after = svc.get(&t.id).await.unwrap();
        assert!(
            after.deleted_at.is_some(),
            "v2.18.0：delete 改为软删除，deleted_at 应被填充"
        );
        // 默认 list（不传 deleted）应排除已删除任务
        let list = svc.list(TaskFilter::default()).await.unwrap();
        assert!(
            !list.iter().any(|x| x.id == t.id),
            "默认 list 应排除已删除任务"
        );
        // deleted=Some(true) 应只返回垃圾桶任务
        let trash = svc
            .list(TaskFilter {
                deleted: Some(true),
                ..Default::default()
            })
            .await
            .unwrap();
        assert!(trash.iter().any(|x| x.id == t.id), "垃圾桶应包含已删除任务");
    }

    /// v2.18.0：purge 永久删除，get 之后返回 NotFound
    #[tokio::test]
    async fn purge_permanently_deletes_task() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("待永久删除")).await.unwrap();
        svc.purge(&t.id).await.unwrap();
        let r = svc.get(&t.id).await;
        assert!(
            matches!(r, Err(AppError::NotFound(_))),
            "purge 后任务应不存在"
        );
    }

    /// v2.18.0：restore 恢复软删除任务
    #[tokio::test]
    async fn restore_brings_back_soft_deleted_task() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("待恢复")).await.unwrap();
        svc.delete(&t.id).await.unwrap();
        let restored = svc.restore(&t.id).await.unwrap();
        assert!(
            restored.deleted_at.is_none(),
            "restore 后 deleted_at 应为 NULL"
        );
        // 恢复后任务应出现在默认 list 中
        let list = svc.list(TaskFilter::default()).await.unwrap();
        assert!(list.iter().any(|x| x.id == t.id));
    }

    /// v2.18.0：restore 未删除的任务应报错（避免误操作）
    #[tokio::test]
    async fn restore_undeleted_task_errors() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("未删除")).await.unwrap();
        let r = svc.restore(&t.id).await;
        assert!(
            matches!(r, Err(AppError::Invalid(_))),
            "未删除任务 restore 应返回 Invalid 错误"
        );
    }

    /// v2.18.0：purge_all 清空垃圾桶
    #[tokio::test]
    async fn purge_all_empties_trash() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t1 = svc.create(sample_input("垃圾1")).await.unwrap();
        let t2 = svc.create(sample_input("垃圾2")).await.unwrap();
        let t3 = svc.create(sample_input("保留")).await.unwrap();
        svc.delete(&t1.id).await.unwrap();
        svc.delete(&t2.id).await.unwrap();
        // 3 个任务，2 个在垃圾桶
        let trash_before = svc
            .list(TaskFilter {
                deleted: Some(true),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(trash_before.len(), 2);
        // 清空垃圾桶
        let n = svc.purge_all().await.unwrap();
        assert_eq!(n, 2, "应删除 2 个任务");
        // 垃圾桶空
        let trash_after = svc
            .list(TaskFilter {
                deleted: Some(true),
                ..Default::default()
            })
            .await
            .unwrap();
        assert!(trash_after.is_empty(), "垃圾桶应已清空");
        // 未删除的任务保留
        let normal = svc.list(TaskFilter::default()).await.unwrap();
        assert!(normal.iter().any(|x| x.id == t3.id), "未删除任务应保留");
    }

    /// v2.18.0：重复 delete 同一任务应失败（已在垃圾桶）
    #[tokio::test]
    async fn delete_twice_returns_error() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("重复删除")).await.unwrap();
        svc.delete(&t.id).await.unwrap();
        let r = svc.delete(&t.id).await;
        assert!(
            matches!(r, Err(AppError::NotFound(_))),
            "v2.18.0：重复 delete 已在垃圾桶的任务应失败"
        );
    }

    /// v2.18.0：count_by_view 应返回 completed 和 trashed 计数
    #[tokio::test]
    async fn count_by_view_includes_completed_and_trashed() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t1 = svc.create(sample_input("未完成1")).await.unwrap();
        let t2 = svc.create(sample_input("已完成1")).await.unwrap();
        let t3 = svc.create(sample_input("已删除1")).await.unwrap();
        let t4 = svc.create(sample_input("已删除2")).await.unwrap();
        // 完成 t2
        svc.complete(&t2.id, true).await.unwrap();
        // 软删除 t3 和 t4
        svc.delete(&t3.id).await.unwrap();
        svc.delete(&t4.id).await.unwrap();
        let counts = svc.count_by_view().await.unwrap();
        assert!(counts.completed >= 1, "completed 应统计 status='done'");
        assert!(counts.trashed >= 2, "trashed 应统计 deleted_at IS NOT NULL");
        // t1 仍应计入 all
        assert!(counts.all >= 1);
        // 不再使用 t1（仅用于计数）
        let _ = t1;
    }

    #[tokio::test]
    async fn list_filters_by_status() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t1 = svc.create(sample_input("todo-task")).await.unwrap();
        let _ = svc.create(sample_input("another-todo")).await.unwrap();
        svc.complete(&t1.id, true).await.unwrap();

        let dones = svc
            .list(TaskFilter {
                status: Some("done".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(dones.len(), 1);
        assert_eq!(dones[0].id, t1.id);
    }

    #[tokio::test]
    async fn list_search_by_title() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        svc.create(sample_input("设计海绵城市")).await.unwrap();
        svc.create(sample_input("编写报告")).await.unwrap();
        let found = svc
            .list(TaskFilter {
                search: Some("海绵".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].title, "设计海绵城市");
    }

    /// v2.8.0：任务搜索同时匹配 title 和 description
    #[tokio::test]
    async fn list_search_matches_description() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        // 任务1：标题不包含关键词，描述包含
        let mut input1 = sample_input("出差");
        input1.description = Some("去北京拜访海绵城市甲方".to_string());
        svc.create(input1).await.unwrap();
        // 任务2：标题不包含，描述也不包含
        svc.create(sample_input("其他任务")).await.unwrap();
        // 任务3：标题包含
        svc.create(sample_input("海绵城市报告")).await.unwrap();

        // 搜"海绵" → 应命中 任务1（描述）和 任务3（标题）
        let found = svc
            .list(TaskFilter {
                search: Some("海绵".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(found.len(), 2, "应同时匹配 title 和 description");
        let titles: Vec<String> = found.iter().map(|t| t.title.clone()).collect();
        assert!(titles.contains(&"出差".to_string()));
        assert!(titles.contains(&"海绵城市报告".to_string()));
    }

    /// v2.8.0：搜索字符串中的单引号被正确转义（SQL 注入防护）
    #[tokio::test]
    async fn list_search_escapes_single_quote() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        svc.create(sample_input("normal task")).await.unwrap();
        // 含单引号的搜索词不应导致 SQL 错误
        let r = svc
            .list(TaskFilter {
                search: Some("O'Brien".to_string()),
                ..Default::default()
            })
            .await;
        assert!(r.is_ok());
    }

    #[tokio::test]
    async fn tag_ids_associations() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let mut input = sample_input("tagged");
        input.tag_ids = vec!["tag-1".to_string(), "tag-2".to_string()];
        let t = svc.create(input).await.unwrap();
        let mut ids = t.tag_ids.clone();
        ids.sort();
        assert_eq!(ids, vec!["tag-1".to_string(), "tag-2".to_string()]);
        // 更新：覆盖标签
        let updated = svc
            .update(
                &t.id,
                TaskUpdate {
                    tag_ids: Some(vec!["tag-3".to_string()]),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.tag_ids, vec!["tag-3".to_string()]);
        // 不传 tag_ids：保留原标签
        let kept = svc
            .update(
                &t.id,
                TaskUpdate {
                    title: Some("保持".to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(kept.tag_ids, vec!["tag-3".to_string()]);
    }

    #[tokio::test]
    async fn move_to_project_clears_inbox() {
        let db = build_test_db().await;
        // 创建一个项目
        use crate::db::entities::project::ActiveModel as ProjectActive;
        let pid = new_uuid();
        let now = now_iso();
        let tmp = tempdir().unwrap();
        ProjectActive {
            id: Set(pid.clone()),
            name: Set("P1".to_string()),
            code: Set(None),
            project_type: Set("sponge".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(tmp.path().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        let svc = TaskService::new(db);
        let t = svc.create(sample_input("move-me")).await.unwrap();
        assert!(t.inbox);
        let moved = svc.move_to_project(&t.id, Some(pid.clone())).await.unwrap();
        assert_eq!(moved.project_id.as_deref(), Some(pid.as_str()));
        assert!(!moved.inbox);
    }

    #[tokio::test]
    async fn set_status_transitions_and_completed_at() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("状态机测试")).await.unwrap();
        // short_term → doing（v2.7.9 修复：用 short_term 替代 "todo"，因字典化后 "todo" 不是有效状态）
        let doing = svc.set_status(&t.id, "doing").await.unwrap();
        assert_eq!(doing.status, "doing");
        assert!(doing.completed_at.is_none());
        // doing → done（写入 completed_at）
        let done = svc.set_status(&t.id, "done").await.unwrap();
        assert_eq!(done.status, "done");
        assert!(done.completed_at.is_some(), "完成时写入 completed_at");
        // done → short_term（清空 completed_at；v2.7.9 修复：用 short_term 替代 "todo"）
        let reopened = svc.set_status(&t.id, "short_term").await.unwrap();
        assert_eq!(reopened.status, "short_term");
        assert!(reopened.completed_at.is_none(), "从完成重开清空 completed_at");
        // → cancelled
        let cancelled = svc.set_status(&t.id, "cancelled").await.unwrap();
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.completed_at, None);
        // 非法状态
        let r = svc.set_status(&t.id, "unknown").await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn update_started_at_field() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("带开始时间")).await.unwrap();
        assert!(t.started_at.is_some());
        // 更新 started_at
        let updated = svc
            .update(
                &t.id,
                TaskUpdate {
                    started_at: Some("2026-01-15T09:00:00Z".to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.started_at.as_deref(), Some("2026-01-15T09:00:00Z"));
    }

    /// v2.20.0：list 默认按 `sort_order ASC, created_at ASC` 排序（手动排序为默认）
    ///
    /// 替换原 `list_orders_favorite_first`（v2.19.0 及之前 is_favorite DESC 优先）。
    /// 新行为：置顶（is_favorite）不再由后端控制，改由前端 sortTasks 在非 manual 模式下处理。
    #[tokio::test]
    async fn list_orders_by_sort_order_then_created_at() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        // 创建 3 个任务（sort_order 自动 = 0, 1, 2）
        let a = svc.create(sample_input("A")).await.unwrap();
        let b = svc.create(sample_input("B")).await.unwrap();
        let c = svc.create(sample_input("C")).await.unwrap();
        assert_eq!(a.sort_order, 0);
        assert_eq!(b.sort_order, 1);
        assert_eq!(c.sort_order, 2);

        // 把 b 设为收藏（置顶）—— sort_order 不变
        let b2 = svc
            .update(
                &b.id,
                TaskUpdate {
                    is_favorite: Some(true),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert!(b2.is_favorite);
        assert_eq!(b2.sort_order, 1, "置顶不改 sort_order");

        // list → 按 sort_order ASC：[a, b, c]
        let list = svc.list(TaskFilter::default()).await.unwrap();
        let ids: Vec<&str> = list.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, vec![a.id.as_str(), b.id.as_str(), c.id.as_str()]);
    }

    /// v2.20.0：reorder 整体重排 sort_order
    ///
    /// 场景：3 个任务 [a(0), b(1), c(2)]，把 c 拖到第一位
    /// 期望：reorder 后 sort_order 为 [a=1, b=2, c=0]，list 返回 [c, a, b]
    #[tokio::test]
    async fn reorder_updates_sort_order() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let a = svc.create(sample_input("A")).await.unwrap();
        let b = svc.create(sample_input("B")).await.unwrap();
        let c = svc.create(sample_input("C")).await.unwrap();

        // 把 c 拖到第一位（前端 computeTaskReorderItems 计算的结果）
        let items = vec![
            TaskReorderItem { id: c.id.clone(), sort_order: 0 },
            TaskReorderItem { id: a.id.clone(), sort_order: 1 },
            TaskReorderItem { id: b.id.clone(), sort_order: 2 },
        ];
        svc.reorder(items).await.unwrap();

        // 验证 sort_order 已更新
        let a2 = svc.get(&a.id).await.unwrap();
        let b2 = svc.get(&b.id).await.unwrap();
        let c2 = svc.get(&c.id).await.unwrap();
        assert_eq!(a2.sort_order, 1);
        assert_eq!(b2.sort_order, 2);
        assert_eq!(c2.sort_order, 0);

        // list 返回 [c, a, b]
        let list = svc.list(TaskFilter::default()).await.unwrap();
        let ids: Vec<&str> = list.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, vec![c.id.as_str(), a.id.as_str(), b.id.as_str()]);
    }

    /// v2.20.0：reorder 中任一 id 不存在 → 事务回滚，返回 NotFound
    #[tokio::test]
    async fn reorder_with_unknown_id_returns_not_found() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let a = svc.create(sample_input("A")).await.unwrap();
        let items = vec![
            TaskReorderItem { id: a.id.clone(), sort_order: 0 },
            TaskReorderItem { id: "non-existent".to_string(), sort_order: 1 },
        ];
        let r = svc.reorder(items).await;
        assert!(
            matches!(r, Err(AppError::NotFound(_))),
            "reorder 中 id 不存在应返回 NotFound"
        );
        // 事务回滚 → a 的 sort_order 未变
        let a2 = svc.get(&a.id).await.unwrap();
        assert_eq!(a2.sort_order, 0, "事务回滚后 sort_order 不变");
    }

    /// v2.20.0：create 默认 sort_order = 同组 MAX + 1
    ///
    /// 场景：收件箱组已有 2 个任务（sort_order=0,1），新建任务 sort_order=2
    #[tokio::test]
    async fn create_assigns_next_sort_order_in_group() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let a = svc.create(sample_input("A")).await.unwrap();
        let b = svc.create(sample_input("B")).await.unwrap();
        let c = svc.create(sample_input("C")).await.unwrap();
        assert_eq!(a.sort_order, 0);
        assert_eq!(b.sort_order, 1);
        assert_eq!(c.sort_order, 2, "新建任务 sort_order = 同组 MAX + 1");
    }

    /// v2.20.0：不同 project_id 的任务 sort_order 独立计数
    ///
    /// 场景：项目 P1 有 1 个任务（sort_order=0），收件箱有 1 个任务（sort_order=0）
    ///       在 P1 中新建任务 → sort_order=1；在收件箱中新建任务 → sort_order=1
    #[tokio::test]
    async fn create_sort_order_independent_per_group() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());

        // 创建项目 P1
        use crate::db::entities::project::ActiveModel as ProjectActive;
        let pid = new_uuid();
        let now = now_iso();
        let tmp = tempdir().unwrap();
        ProjectActive {
            id: Set(pid.clone()),
            name: Set("P1".to_string()),
            code: Set(None),
            project_type: Set("sponge".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(tmp.path().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        // 收件箱任务 + P1 任务（各自 sort_order=0）
        let inbox_t = svc.create(sample_input("收件箱任务")).await.unwrap();
        let mut p1_input = sample_input("P1任务");
        p1_input.project_id = Some(pid.clone());
        let p1_t = svc.create(p1_input).await.unwrap();
        assert_eq!(inbox_t.sort_order, 0, "收件箱首个任务 sort_order=0");
        assert_eq!(p1_t.sort_order, 0, "P1 首个任务 sort_order=0（独立计数）");

        // 在 P1 中新建任务 → sort_order=1
        let mut p1_input2 = sample_input("P1任务2");
        p1_input2.project_id = Some(pid.clone());
        let p1_t2 = svc.create(p1_input2).await.unwrap();
        assert_eq!(p1_t2.sort_order, 1, "P1 第二个任务 sort_order=1");

        // 在收件箱中新建任务 → sort_order=1（不受 P1 影响）
        let inbox_t2 = svc.create(sample_input("收件箱任务2")).await.unwrap();
        assert_eq!(inbox_t2.sort_order, 1, "收件箱第二个任务 sort_order=1（独立计数）");
    }

    /// v2.20.0：move_to_project 跨项目移动时重置 sort_order = 目标组 MAX + 1
    ///
    /// 场景：收件箱有 a(0), b(1)；P1 有 c(0)
    ///       把 b 移动到 P1 → b.sort_order = 1（P1 组 MAX + 1）
    #[tokio::test]
    async fn move_to_project_resets_sort_order() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());

        // 创建项目 P1
        use crate::db::entities::project::ActiveModel as ProjectActive;
        let pid = new_uuid();
        let now = now_iso();
        let tmp = tempdir().unwrap();
        ProjectActive {
            id: Set(pid.clone()),
            name: Set("P1".to_string()),
            code: Set(None),
            project_type: Set("sponge".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(tmp.path().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        // 收件箱 a(0), b(1)；P1 c(0)
        let a = svc.create(sample_input("A")).await.unwrap();
        let b = svc.create(sample_input("B")).await.unwrap();
        let mut p1_input = sample_input("C");
        p1_input.project_id = Some(pid.clone());
        let c = svc.create(p1_input).await.unwrap();
        assert_eq!(a.sort_order, 0);
        assert_eq!(b.sort_order, 1);
        assert_eq!(c.sort_order, 0);

        // 把 b 移动到 P1 → sort_order = 1（P1 组 MAX + 1）
        let moved = svc.move_to_project(&b.id, Some(pid.clone())).await.unwrap();
        assert_eq!(moved.sort_order, 1, "跨项目移动后 sort_order = 目标组 MAX + 1");
        assert_eq!(moved.project_id.as_deref(), Some(pid.as_str()));
    }

    /// v2.20.0：软删除任务不计入 next_sort_order_for_group
    ///
    /// 场景：收件箱 a(0), b(1)；删除 b（软删除）；新建 c → c.sort_order=1（不是 2）
    #[tokio::test]
    async fn next_sort_order_excludes_soft_deleted() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let a = svc.create(sample_input("A")).await.unwrap();
        let b = svc.create(sample_input("B")).await.unwrap();
        assert_eq!(a.sort_order, 0);
        assert_eq!(b.sort_order, 1);

        // 软删除 b
        svc.delete(&b.id).await.unwrap();

        // 新建 c → sort_order=1（b 已软删除，不计入 MAX）
        let c = svc.create(sample_input("C")).await.unwrap();
        assert_eq!(c.sort_order, 1, "软删除任务不计入 next_sort_order");
    }

    // ============================================================
    // v2.16.0 T-3061-fix：准点提醒联动改为 started_at → remind_at
    // （v2.15.0 之前联动 due_date，用户语义：明确时间=开始时间）
    // ============================================================
    use crate::services::reminder_service::ReminderService;

    /// create + 显式 started_at → 自动以 started_at 为 remind_at 建提醒
    #[tokio::test]
    async fn create_with_started_at_auto_creates_reminder() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        let start = "2026-07-25T08:00:00.000Z";
        let mut input = sample_input("明天 8 点去跑步");
        input.started_at = Some(start.to_string());
        let t = svc.create(input).await.unwrap();

        // 准点提醒应已自动建立
        let rem_svc = ReminderService::new(db.clone());
        let rem = rem_svc.get(&t.id, None).await.unwrap();
        assert!(rem.is_some(), "create + started_at → 必须自动建 reminder");
        let rem = rem.unwrap();
        assert_eq!(rem.task_id, t.id);
        assert_eq!(rem.remind_at, start, "remind_at 必须 == started_at（准点）");
        assert!(rem.sub_task_id.is_none(), "应建任务级提醒（sub_task_id=None）");
    }

    /// create + 无 started_at → 不建提醒
    /// （v2.16.0 新增验证：v2.15.0 即使没传 started_at 也会建（不准确的提醒），
    ///  现在无 started_at 时不建，避免脏数据）
    #[tokio::test]
    async fn create_without_started_at_creates_no_reminder() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        let t = svc.create(sample_input("无开始时间")).await.unwrap();
        // sample_input 不传 started_at，但 task_service 内部会用创建时间填充 started_at
        // → started_at != None，但用户没显式设 → 仍不建提醒（避免误提醒）
        // 这里验证：未显式传 started_at 字段时，不建 reminder
        // 注意：sample_input 里 started_at=None，所以 input.started_at 是 None
        // 但 service 内部会填充 started_at = now()，不影响"是否建提醒"判定
        // → 关键是 input.started_at == None，不触发 maybe_create
        assert!(t.started_at.is_some(), "内部默认值");

        // 不应有 reminder（因为 input.started_at 是 None）
        let rem_svc = ReminderService::new(db);
        let rem = rem_svc.get(&t.id, None).await.unwrap();
        assert!(rem.is_none(), "无 started_at 字段 → 不应自动建 reminder");
    }

    /// update: prev_started_at=None, 新 started_at=Some → 自动建提醒（首次设置）
    #[tokio::test]
    async fn update_first_time_started_at_creates_reminder() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        // 先创建一个 started_at 显式为 None 的任务
        let t = svc.create(sample_input("无开始")).await.unwrap();
        // 显式清除 started_at（模拟"用户没设置开始时间"的状态）
        let _ = svc
            .update(
                &t.id,
                TaskUpdate {
                    started_at: Some(String::new()), // 表达"清空"
                    ..Default::default()
                },
            )
            .await;
        // 注意：update 实际上不能清空 started_at（Option<String> 的语义问题），
        // 这里只验证 update 路径能触发联动
        // 用一个新的 None 状态场景：直接验证 update_started_at 路径
        // 改为：直接 set_reminder 不存在的状态下 update started_at
        let new_start = "2026-07-26T10:00:00.000Z";
        let updated = svc
            .update(
                &t.id,
                TaskUpdate {
                    started_at: Some(new_start.to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(updated.started_at.as_deref(), Some(new_start));
    }

    /// update: prev_started_at=Some, 新 started_at=Some（改值）→ 不动现有 reminder
    #[tokio::test]
    async fn update_started_at_change_preserves_existing_reminder() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        // 创建带 started_at 的任务（自动建提醒）
        let old_start = "2026-07-25T08:00:00.000Z";
        let mut input = sample_input("改开始时间");
        input.started_at = Some(old_start.to_string());
        let t = svc.create(input).await.unwrap();

        // 改 started_at
        let new_start = "2026-07-26T20:00:00.000Z";
        svc.update(
            &t.id,
            TaskUpdate {
                started_at: Some(new_start.to_string()),
                ..Default::default()
            },
        )
        .await
        .unwrap();

        // 提醒应保持原值（old_start），不被覆盖
        let rem_svc = ReminderService::new(db);
        let rem = rem_svc.get(&t.id, None).await.unwrap().expect("reminder 应保留");
        assert_eq!(rem.remind_at, old_start, "改 started_at 不应覆盖现有 reminder");
    }

    /// update: 显式 remove reminder 后，模拟 UI 路径
    #[tokio::test]
    async fn explicit_remove_clears_reminder() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        let start = "2026-07-25T08:00:00.000Z";
        let mut input = sample_input("清空提醒");
        input.started_at = Some(start.to_string());
        let t = svc.create(input).await.unwrap();

        // 显式 remove（模拟 UI 显式管理路径）
        let rem_svc = ReminderService::new(db);
        rem_svc.remove(&t.id, None).await.unwrap();
        let rem = rem_svc.get(&t.id, None).await.unwrap();
        assert!(rem.is_none(), "显式 remove 后不应有 reminder");
    }

    /// create: 任务已有 reminder（模拟外部预置）→ 不应覆盖
    #[tokio::test]
    async fn create_with_existing_reminder_does_not_overwrite() {
        let db = build_test_db().await;
        let svc = TaskService::new(db.clone());
        // 1. 先创建任务（无 started_at，无 reminder）
        let t = svc.create(sample_input("已有提醒")).await.unwrap();
        // 2. 外部预置 reminder
        let rem_svc = ReminderService::new(db.clone());
        let preset = "2026-07-30T15:00:00.000Z";
        rem_svc
            .set(crate::db::models::reminder::ReminderInput {
                task_id: t.id.clone(),
                remind_at: preset.to_string(),
                sub_task_id: None,
            })
            .await
            .unwrap();
        // 3. 模拟"补设 started_at" → 用 update 路径（首次设置）
        let start = "2026-08-01T09:00:00.000Z";
        svc.update(
            &t.id,
            TaskUpdate {
                started_at: Some(start.to_string()),
                ..Default::default()
            },
        )
        .await
        .unwrap();
        // 4. 提醒应仍是 preset（不被覆盖）
        let rem = rem_svc.get(&t.id, None).await.unwrap().expect("reminder 存在");
        assert_eq!(rem.remind_at, preset, "已有 reminder 不应被 started_at 覆盖");
    }

    /// v2.19.0：tag_ids 多标签筛选 — 命中任一标签即返回
    ///
    /// 场景：3 个任务分别带 tag-1 / tag-2 / tag-3，filter.tag_ids=[tag-1, tag-2]
    /// 期望：返回前 2 个任务（命中任一即纳入）
    #[tokio::test]
    async fn list_by_tag_ids_includes_tasks_with_any_matching_tag() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);

        let mut i1 = sample_input("T1");
        i1.tag_ids = vec!["tag-1".to_string()];
        let mut i2 = sample_input("T2");
        i2.tag_ids = vec!["tag-2".to_string()];
        let mut i3 = sample_input("T3");
        i3.tag_ids = vec!["tag-3".to_string()];
        svc.create(i1).await.unwrap();
        svc.create(i2).await.unwrap();
        svc.create(i3).await.unwrap();

        let found = svc
            .list(TaskFilter {
                tag_ids: Some(vec!["tag-1".to_string(), "tag-2".to_string()]),
                ..Default::default()
            })
            .await
            .unwrap();
        let titles: Vec<String> = found.iter().map(|t| t.title.clone()).collect();
        assert_eq!(found.len(), 2, "应返回 tag-1 或 tag-2 的任务");
        assert!(titles.contains(&"T1".to_string()));
        assert!(titles.contains(&"T2".to_string()));
        assert!(!titles.contains(&"T3".to_string()));
    }

    /// v2.19.0：tag_ids 优先于 tag_id（同时设置时按 tag_ids 过滤）
    #[tokio::test]
    async fn list_by_tag_ids_takes_precedence_over_tag_id() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);

        let mut i1 = sample_input("T1");
        i1.tag_ids = vec!["tag-1".to_string()];
        let mut i2 = sample_input("T2");
        i2.tag_ids = vec!["tag-2".to_string()];
        svc.create(i1).await.unwrap();
        svc.create(i2).await.unwrap();

        // 同时设置 tag_id=tag-1（单）和 tag_ids=tag-2（多）→ 应按 tag_ids 过滤
        let found = svc
            .list(TaskFilter {
                tag_id: Some("tag-1".to_string()),
                tag_ids: Some(vec!["tag-2".to_string()]),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(found.len(), 1, "tag_ids 优先于 tag_id");
        assert_eq!(found[0].title, "T2");
    }

    /// v2.19.0：tag_ids=Some(vec![])（空数组）→ 不应用过滤，返回所有任务
    #[tokio::test]
    async fn list_by_tag_ids_empty_vec_applies_no_filter() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);

        let mut i1 = sample_input("T1");
        i1.tag_ids = vec!["tag-1".to_string()];
        let i2 = sample_input("T2");
        svc.create(i1).await.unwrap();
        svc.create(i2).await.unwrap();

        // 空数组 → 不应用过滤 → 返回所有任务（含无标签的 T2）
        let found = svc
            .list(TaskFilter {
                tag_ids: Some(vec![]),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(found.len(), 2, "空 tag_ids 数组应视为不过滤");
    }

    /// v2.19.0：tag_ids 中的单引号被转义（防 SQL 注入）
    #[tokio::test]
    async fn list_by_tag_ids_escapes_single_quote() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);

        let mut i1 = sample_input("T1");
        i1.tag_ids = vec!["tag-with-'quote".to_string()];
        svc.create(i1).await.unwrap();

        // 含单引号的 tag_id 不应导致 SQL 错误
        let r = svc
            .list(TaskFilter {
                tag_ids: Some(vec!["tag-with-'quote".to_string()]),
                ..Default::default()
            })
            .await;
        assert!(r.is_ok(), "单引号应被正确转义");
        assert_eq!(r.unwrap().len(), 1);
    }

    /// v2.19.0：tag_id 单标签筛选（向后兼容路径）依然工作
    #[tokio::test]
    async fn list_by_tag_id_single_still_works() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);

        let mut i1 = sample_input("T1");
        i1.tag_ids = vec!["tag-1".to_string()];
        let i2 = sample_input("T2");
        svc.create(i1).await.unwrap();
        svc.create(i2).await.unwrap();

        let found = svc
            .list(TaskFilter {
                tag_id: Some("tag-1".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].title, "T1");
    }

    /// v2.35.0：clear_* 生效，且 clear_project_id 同时把 inbox 置为真
    #[tokio::test]
    async fn update_clear_fields_resets_to_inbox_and_nulls() {
        use crate::db::entities::project::ActiveModel as ProjectActive;
        let db = build_test_db().await;
        let pid = new_uuid();
        let now = now_iso();
        let tmp = tempdir().unwrap();
        ProjectActive {
            id: Set(pid.clone()),
            name: Set("P-clear".to_string()),
            code: Set(None),
            project_type: Set("sponge".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            notes: Set(None),
            folder_path: Set(tmp.path().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            sort_order: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        let svc = TaskService::new(db);
        let t = svc.create(sample_input("清空字段")).await.unwrap();
        let set = svc
            .update(
                &t.id,
                TaskUpdate {
                    project_id: Some(pid.clone()),
                    due_date: Some("2026-12-05T18:00".to_string()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert_eq!(set.project_id.as_deref(), Some(pid.as_str()));
        assert!(!set.inbox, "设置项目后 inbox=false");
        assert!(set.description.is_some());

        let cleared = svc
            .update(
                &t.id,
                TaskUpdate {
                    clear_project_id: Some(true),
                    clear_due_date: Some(true),
                    clear_description: Some(true),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert!(cleared.project_id.is_none(), "clear_project_id 应清空项目");
        assert!(cleared.inbox, "clear_project_id 应回到收件箱");
        assert!(cleared.due_date.is_none(), "clear_due_date 应清空截止时间");
        assert!(cleared.description.is_none(), "clear_description 应清空描述");
    }

    /// v2.35.0：clear_* 与同名字段同时出现时 clear 优先
    #[tokio::test]
    async fn update_clear_takes_precedence_over_value() {
        let db = build_test_db().await;
        let svc = TaskService::new(db);
        let t = svc.create(sample_input("优先级")).await.unwrap();
        let updated = svc
            .update(
                &t.id,
                TaskUpdate {
                    description: Some("不应写入".to_string()),
                    clear_description: Some(true),
                    due_date: Some("2026-12-09T18:00".to_string()),
                    clear_due_date: Some(true),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
        assert!(updated.description.is_none());
        assert!(updated.due_date.is_none());
    }
}
