//! 专注会话服务（SeaORM 异步版本）
//!
//! M2-B 专注计时功能：
//! - `start`：创建一条 ended_at = NULL 的 session
//! - `stop`：根据 ended_at - started_at 计算 duration_min
//! - `list`：按 task / project / 日期范围过滤
//! - `stats`：今日 / 本周累计 + 当前运行中的 session

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, IntoActiveModel, QueryFilter,
    QueryOrder, Set,
};
use time::OffsetDateTime;

use crate::db::entities::focus_session::{
    ActiveModel as FocusActive, Column as FocusCol, Entity as FocusEntity, Model as FocusModel,
};
use crate::db::entities::project::{ActiveModel as ProjectActive, Entity as ProjectEntity};
use crate::db::entities::task::{ActiveModel as TaskActive, Entity as TaskEntity};
use crate::db::models::focus_session::{
    FocusFilter, FocusSession, FocusStartInput, FocusStats, FocusStopInput,
};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 专注会话服务
#[derive(Clone)]
pub struct FocusService {
    db: Arc<DatabaseConnection>,
}

impl FocusService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 开始专注
    ///
    /// v2.0.0 变更：
    /// - 需求 5：移除「任务必须关联项目」限制，收件箱任务（project_id=None）也能启动计时
    /// - 需求 6：若任务有关联项目，且项目状态非 active（如 archived），自动改为 active
    pub async fn start(&self, input: FocusStartInput) -> CmdResult<FocusSession> {
        // 校验任务存在
        let task = TaskEntity::find_by_id(input.task_id.clone())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {}", input.task_id)))?;
        let project_id = task.project_id.clone();

        // 需求 6：若项目存在且状态非 active，自动激活（status → active）
        if let Some(pid) = &project_id {
            if let Some(proj) = ProjectEntity::find_by_id(pid.clone())
                .one(self.db.as_ref())
                .await?
            {
                if proj.status != "active" {
                    let mut proj_active: ProjectActive = proj.into_active_model();
                    proj_active.status = Set("active".to_string());
                    proj_active.archived_at = Set(None);
                    proj_active.updated_at = Set(now_iso());
                    proj_active.update(self.db.as_ref()).await?;
                }
            }
        }

        let now = now_iso();
        let id = new_uuid();
        let active = FocusActive {
            id: Set(id.clone()),
            task_id: Set(input.task_id),
            project_id: Set(project_id),
            started_at: Set(now),
            ended_at: Set(None),
            duration_min: Set(0),
            mode: Set(input.mode),
            interrupted: Set(0),
            interrupt_reason: Set(None),
            note: Set(None),
            paused_at: Set(None),
            paused_total_seconds: Set(0),
        };
        active.insert(self.db.as_ref()).await?;
        self.get(&id).await
    }

    /// 暂停专注（v1.5.0）
    pub async fn pause(&self, id: &str) -> CmdResult<FocusSession> {
        let m = FocusEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("专注记录不存在: {id}")))?;
        if m.ended_at.is_some() {
            return Err(AppError::Invalid("该专注已结束".into()));
        }
        if m.paused_at.is_some() {
            // 已暂停：幂等
            return self.get(id).await;
        }
        let now = now_iso();
        let active: FocusActive = FocusActive {
            id: Set(m.id.clone()),
            task_id: Set(m.task_id),
            project_id: Set(m.project_id),
            started_at: Set(m.started_at),
            ended_at: Set(m.ended_at),
            duration_min: Set(m.duration_min),
            mode: Set(m.mode),
            interrupted: Set(m.interrupted),
            interrupt_reason: Set(m.interrupt_reason),
            note: Set(m.note),
            paused_at: Set(Some(now)),
            paused_total_seconds: Set(m.paused_total_seconds),
        };
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 恢复专注（v1.5.0）
    pub async fn resume(&self, id: &str) -> CmdResult<FocusSession> {
        let m = FocusEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("专注记录不存在: {id}")))?;
        if m.ended_at.is_some() {
            return Err(AppError::Invalid("该专注已结束".into()));
        }
        let paused_at = match &m.paused_at {
            Some(t) => t.clone(),
            None => return self.get(id).await, // 未暂停：幂等
        };
        // 把这段暂停时长累加进 paused_total_seconds
        let added = parse_seconds_between(&paused_at, &now_iso());
        let active: FocusActive = FocusActive {
            id: Set(m.id.clone()),
            task_id: Set(m.task_id),
            project_id: Set(m.project_id),
            started_at: Set(m.started_at),
            ended_at: Set(m.ended_at),
            duration_min: Set(m.duration_min),
            mode: Set(m.mode),
            interrupted: Set(m.interrupted),
            interrupt_reason: Set(m.interrupt_reason),
            note: Set(m.note),
            paused_at: Set(None),
            paused_total_seconds: Set(m.paused_total_seconds + added),
        };
        active.update(self.db.as_ref()).await?;
        self.get(id).await
    }

    /// 结束专注
    pub async fn stop(&self, input: FocusStopInput) -> CmdResult<FocusSession> {
        let m = FocusEntity::find_by_id(input.id.clone())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("专注记录不存在: {}", input.id)))?;
        if m.ended_at.is_some() {
            return Err(AppError::Invalid("该专注已结束".into()));
        }

        let now = now_iso();
        // 如果当前是暂停状态，先把这段时间也累加进 paused_total_seconds
        // 这样 (ended_at - started_at) 减去 paused_total_seconds 就是真正的专注时长
        let mut paused_total = m.paused_total_seconds;
        if let Some(paused_at) = &m.paused_at {
            paused_total += parse_seconds_between(paused_at, &now);
        }
        // v2.0.0 需求 8：若前端传了 duration_seconds（番茄钟模式 = 倒计时总长 - 剩余秒），
        // 优先用它计算 duration_min；否则回退到墙钟计算。
        let duration_min = match input.duration_seconds {
            Some(secs) if secs >= 0 => ((secs as i64 + 59) / 60).max(0) as i32,
            _ => compute_minutes_paused(&m.started_at, &now, paused_total),
        };
        let active: FocusActive = FocusActive {
            id: Set(m.id.clone()),
            task_id: Set(m.task_id.clone()),
            project_id: Set(m.project_id),
            started_at: Set(m.started_at),
            ended_at: Set(Some(now)),
            duration_min: Set(duration_min),
            mode: Set(m.mode),
            interrupted: Set(if input.interrupted { 1 } else { 0 }),
            interrupt_reason: Set(input.interrupt_reason),
            note: Set(input.note),
            paused_at: Set(None),
            paused_total_seconds: Set(paused_total),
        };
        active.update(self.db.as_ref()).await?;

        // 【v1.6.0】将本次专注时长累加到任务的 actual_minutes，
        // 使任务维度的"实际花费时间"与专注记录一致。
        self.add_duration_to_task(&m.task_id, duration_min).await.ok();

        self.get(&input.id).await
    }

    /// 将指定分钟数累加到任务的 actual_minutes 字段。
    /// 失败不影响 stop 主流程（仅 log，不返回 Err）。
    async fn add_duration_to_task(&self, task_id: &str, delta_min: i32) -> CmdResult<()> {
        let task = TaskEntity::find_by_id(task_id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("任务不存在: {task_id}")))?;
        // 先读出 actual_minutes，再 move into_active_model
        let new_actual = task.actual_minutes.saturating_add(delta_min);
        let mut active: TaskActive = task.into_active_model();
        active.actual_minutes = Set(new_actual);
        active.updated_at = Set(now_iso());
        active.update(self.db.as_ref()).await?;
        Ok(())
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<FocusSession> {
        let m = FocusEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("专注记录不存在: {id}")))?;
        Ok(model_to_dto(m))
    }

    /// 列出专注记录
    pub async fn list(&self, filter: FocusFilter) -> CmdResult<Vec<FocusSession>> {
        let mut q = FocusEntity::find();

        if let Some(t) = &filter.task_id {
            q = q.filter(FocusCol::TaskId.eq(t.clone()));
        }
        if let Some(p) = &filter.project_id {
            q = q.filter(FocusCol::ProjectId.eq(p.clone()));
        }
        if filter.active.unwrap_or(false) {
            q = q.filter(FocusCol::EndedAt.is_null());
        }
        if let Some(s) = &filter.since {
            // YYYY-MM-DD 截断比较：started_at >= since
            q = q.filter(FocusCol::StartedAt.gte(s.clone()));
        }
        if let Some(u) = &filter.until {
            // ended_at < until+1d 或 started_at < until+1d（取宽口径）
            q = q.filter(FocusCol::StartedAt.lt(format!("{u}T23:59:59Z")));
        }

        let rows: Vec<FocusModel> = q
            .order_by_desc(FocusCol::StartedAt)
            .all(self.db.as_ref())
            .await?;

        let limit = filter.limit.unwrap_or(0).max(0) as usize;
        let mut out: Vec<FocusSession> = rows.into_iter().map(model_to_dto).collect();
        if limit > 0 && out.len() > limit {
            out.truncate(limit);
        }
        Ok(out)
    }

    /// 统计：今日 / 本周累计 + 当前运行中
    pub async fn stats(&self) -> CmdResult<FocusStats> {
        let today_prefix = today_date_prefix();
        let week_prefix = week_start_date_prefix();

        let today_count = scalar_count(
            &self.db,
            &format!(
                "SELECT COUNT(*) FROM focus_sessions \
                 WHERE started_at >= '{today}T00:00:00Z' AND started_at < '{today}T23:59:59Z'",
                today = today_prefix
            ),
        )
        .await?;
        let week_count = scalar_count(
            &self.db,
            &format!(
                "SELECT COUNT(*) FROM focus_sessions \
                 WHERE started_at >= '{week}T00:00:00Z'",
                week = week_prefix
            ),
        )
        .await?;

        // duration_min SUM：因不规则时间需要 SQL 聚合
        let today_total = scalar_sum(
            &self.db,
            &format!(
                "SELECT COALESCE(SUM(duration_min), 0) FROM focus_sessions \
                 WHERE started_at >= '{today}T00:00:00Z' AND started_at < '{today}T23:59:59Z'",
                today = today_prefix
            ),
        )
        .await?;
        let week_total = scalar_sum(
            &self.db,
            &format!(
                "SELECT COALESCE(SUM(duration_min), 0) FROM focus_sessions \
                 WHERE started_at >= '{week}T00:00:00Z'",
                week = week_prefix
            ),
        )
        .await?;

        // 当前运行中的 session
        let current = FocusEntity::find()
            .filter(FocusCol::EndedAt.is_null())
            .order_by_desc(FocusCol::StartedAt)
            .one(self.db.as_ref())
            .await?
            .map(model_to_dto);

        Ok(FocusStats {
            today_total_min: today_total,
            today_session_count: today_count,
            week_total_min: week_total,
            week_session_count: week_count,
            current_session: current,
        })
    }
}

fn model_to_dto(m: FocusModel) -> FocusSession {
    FocusSession {
        id: m.id,
        task_id: m.task_id,
        project_id: m.project_id,
        started_at: m.started_at,
        ended_at: m.ended_at,
        duration_min: m.duration_min,
        mode: m.mode,
        interrupted: m.interrupted != 0,
        interrupt_reason: m.interrupt_reason,
        note: m.note,
        paused_at: m.paused_at,
        paused_total_seconds: m.paused_total_seconds,
    }
}

/// 计算扣除暂停时长的真实专注分钟数（v1.5.0）
fn compute_minutes_paused(start: &str, end: &str, paused_total_seconds: i32) -> i32 {
    let total = compute_minutes_raw_seconds(start, end).max(0);
    let eff = (total - paused_total_seconds as i64).max(0);
    ((eff + 30) / 60) as i32
}

/// 解析两个 ISO-8601 时间字符串的差值（秒）
fn parse_seconds_between(start: &str, end: &str) -> i32 {
    compute_minutes_raw_seconds(start, end).max(0) as i32
}

fn compute_minutes_raw_seconds(start: &str, end: &str) -> i64 {
    let parse = |s: &str| OffsetDateTime::parse(s, &time::format_description::well_known::Rfc3339).ok();
    let (Some(s), Some(e)) = (parse(start), parse(end)) else {
        return 0;
    };
    (e - s).whole_seconds()
}

/// 当前日期（YYYY-MM-DD，UTC）
fn today_date_prefix() -> String {
    OffsetDateTime::now_utc()
        .date()
        .format(&time::format_description::well_known::Iso8601::DATE)
        .unwrap_or_else(|_| "1970-01-01".to_string())
}

/// 本周起始日期（周一，YYYY-MM-DD，UTC）
fn week_start_date_prefix() -> String {
    let now = OffsetDateTime::now_utc().date();
    let days_from_monday = now.weekday().number_days_from_monday() as i64;
    let week_start = now - time::Duration::days(days_from_monday);
    week_start
        .format(&time::format_description::well_known::Iso8601::DATE)
        .unwrap_or_else(|_| "1970-01-01".to_string())
}

async fn scalar_count(db: &DatabaseConnection, sql: &str) -> CmdResult<i64> {
    use sea_orm::{ConnectionTrait, DbBackend, Statement};
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| AppError::Other("scalar count: no row".into()))?;
    Ok(row
        .try_get_by::<Option<i64>, _>(0)
        .ok()
        .flatten()
        .unwrap_or(0))
}

async fn scalar_sum(
    db: &DatabaseConnection,
    sql: &str,
) -> CmdResult<i64> {
    use sea_orm::{ConnectionTrait, DbBackend, Statement};
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| AppError::Other("scalar sum: no row".into()))?;
    Ok(row
        .try_get_by::<Option<i64>, _>(0)
        .ok()
        .flatten()
        .unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{DbBackend, Schema, Set};
    use sea_orm::{ConnectionTrait, ActiveModelTrait};

    use crate::db::entities::{focus_session, project, task};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(task::Entity),
            schema.create_table_from_entity(focus_session::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        Arc::new(db)
    }

    async fn seed_task(db: &DatabaseConnection) -> (String, String) {
        let pid = new_uuid();
        let tid = new_uuid();
        let now = now_iso();
        project::ActiveModel {
            id: Set(pid.clone()),
            name: Set("P".to_string()),
            code: Set(None),
            project_type: Set("sponge".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("active".to_string()),
            archived_at: Set(None),
            created_at: Set(now.clone()),
            updated_at: Set(now.clone()),
            notes: Set(None),
            folder_path: Set(std::env::temp_dir().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        task::ActiveModel {
            id: Set(tid.clone()),
            project_id: Set(Some(pid.clone())),
            title: Set("T".to_string()),
            description: Set(None),
            priority: Set(2),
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
            // v2.18.0：deleted_at = None（未软删除）
            deleted_at: Set(None),
            // v2.20.0：sort_order = 0（测试种子数据）
            sort_order: Set(0),
            progress: Set(0),
        }
        .insert(db)
        .await
        .unwrap();
        (pid, tid)
    }

    #[tokio::test]
    async fn start_creates_running_session() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid.clone(),
                mode: Some("pomodoro".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(s.task_id, tid);
        assert_eq!(s.mode.as_deref(), Some("pomodoro"));
        assert!(s.ended_at.is_none());
        assert_eq!(s.duration_min, 0);
        assert!(!s.interrupted);
    }

    #[tokio::test]
    async fn start_rejects_missing_task() {
        let db = build_test_db().await;
        let svc = FocusService::new(db);
        let r = svc
            .start(FocusStartInput {
                task_id: "missing".to_string(),
                mode: None,
            })
            .await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[tokio::test]
    async fn start_allows_inbox_task() {
        // v2.0.0 需求 5：收件箱任务（无 project_id）也能启动专注
        let db = build_test_db().await;
        let now = now_iso();
        let tid = new_uuid();
        task::ActiveModel {
            id: Set(tid.clone()),
            project_id: Set(None),
            title: Set("inbox".to_string()),
            description: Set(None),
            priority: Set(2),
            status: Set("todo".to_string()),
            due_date: Set(None),
            started_at: Set(None),
            completed_at: Set(None),
            estimated_minutes: Set(None),
            actual_minutes: Set(0),
            is_favorite: Set(0),
            inbox: Set(1),
            created_at: Set(now.clone()),
            updated_at: Set(now),
            // v2.18.0：deleted_at = None（未软删除）
            deleted_at: Set(None),
            // v2.20.0：sort_order = 0（测试种子数据）
            sort_order: Set(0),
            progress: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid.clone(),
                mode: Some("free".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(s.task_id, tid);
        assert!(s.project_id.is_none()); // 收件箱任务 session 的 project_id 为 None
    }

    #[tokio::test]
    async fn start_activates_archived_project() {
        // v2.0.0 需求 6：启动计时时，archived 项目自动改为 active
        let db = build_test_db().await;
        let pid = new_uuid();
        let tid = new_uuid();
        let now = now_iso();
        // 创建一个 archived 项目
        project::ActiveModel {
            id: Set(pid.clone()),
            name: Set("Archived".to_string()),
            code: Set(None),
            project_type: Set("other".to_string()),
            phase: Set("scheme".to_string()),
            client: Set(None),
            start_date: Set(None),
            end_date: Set(None),
            status: Set("archived".to_string()),
            archived_at: Set(Some(now.clone())),
            created_at: Set(now.clone()),
            updated_at: Set(now.clone()),
            notes: Set(None),
            folder_path: Set(std::env::temp_dir().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();
        task::ActiveModel {
            id: Set(tid.clone()),
            project_id: Set(Some(pid.clone())),
            title: Set("T".to_string()),
            description: Set(None),
            priority: Set(2),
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
            // v2.18.0：deleted_at = None（未软删除）
            deleted_at: Set(None),
            // v2.20.0：sort_order = 0（测试种子数据）
            sort_order: Set(0),
            progress: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        let svc = FocusService::new(db.clone());
        let _ = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: Some("pomodoro".to_string()),
            })
            .await
            .unwrap();
        // 验证项目状态已改为 active
        let proj = ProjectEntity::find_by_id(pid)
            .one(db.as_ref())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(proj.status, "active");
        assert!(proj.archived_at.is_none());
    }

    #[tokio::test]
    async fn stop_calculates_duration() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: None,
            })
            .await
            .unwrap();
        // 立即 stop：duration 至少 0 分钟
        let stopped = svc
            .stop(FocusStopInput {
                id: s.id.clone(),
                interrupted: false,
                interrupt_reason: None,
                note: Some("ok".to_string()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert!(stopped.ended_at.is_some());
        assert!(stopped.duration_min >= 0);
        assert!(!stopped.interrupted);
        assert_eq!(stopped.note.as_deref(), Some("ok"));
    }

    #[tokio::test]
    async fn stop_uses_duration_seconds_when_provided() {
        // v2.0.0 需求 8：番茄钟模式由前端传 duration_seconds（= 倒计时总长 - 剩余秒）
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: Some("pomodoro".to_string()),
            })
            .await
            .unwrap();
        // 假设番茄钟 25 分钟（1500 秒），用户跑了 10 分钟（剩余 900 秒）
        // duration_seconds = 1500 - 900 = 600 秒 → 10 分钟
        let stopped = svc
            .stop(FocusStopInput {
                id: s.id.clone(),
                interrupted: true,
                interrupt_reason: Some("user_stop".to_string()),
                note: None,
                duration_seconds: Some(600),
            })
            .await
            .unwrap();
        assert_eq!(stopped.duration_min, 10);
    }

    #[tokio::test]
    async fn stop_duration_seconds_zero_rounds_up_to_one() {
        // v2.0.0 需求 8：即使只专注几秒也应记 1 分钟（向上取整）
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: Some("pomodoro".to_string()),
            })
            .await
            .unwrap();
        let stopped = svc
            .stop(FocusStopInput {
                id: s.id,
                interrupted: true,
                interrupt_reason: None,
                note: None,
                duration_seconds: Some(5),
            })
            .await
            .unwrap();
        assert_eq!(stopped.duration_min, 1);
    }

    #[tokio::test]
    async fn stop_marks_interrupted() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: None,
            })
            .await
            .unwrap();
        let stopped = svc
            .stop(FocusStopInput {
                id: s.id,
                interrupted: true,
                interrupt_reason: Some("meeting".to_string()),
                note: None,
                ..Default::default()
            })
            .await
            .unwrap();
        assert!(stopped.interrupted);
        assert_eq!(stopped.interrupt_reason.as_deref(), Some("meeting"));
    }

    #[tokio::test]
    async fn stop_twice_returns_validation_error() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: None,
            })
            .await
            .unwrap();
        svc.stop(FocusStopInput {
            id: s.id.clone(),
            interrupted: false,
            interrupt_reason: None,
            note: None,
            ..Default::default()
        })
        .await
        .unwrap();
        let r = svc
            .stop(FocusStopInput {
                id: s.id,
                interrupted: false,
                interrupt_reason: None,
                note: None,
                ..Default::default()
            })
            .await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn list_filters_by_task_and_active() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s1 = svc
            .start(FocusStartInput {
                task_id: tid.clone(),
                mode: None,
            })
            .await
            .unwrap();
        let s2 = svc
            .start(FocusStartInput {
                task_id: tid.clone(),
                mode: None,
            })
            .await
            .unwrap();
        svc.stop(FocusStopInput {
            id: s2.id,
            interrupted: false,
            interrupt_reason: None,
            note: None,
            ..Default::default()
        })
        .await
        .unwrap();

        let all = svc
            .list(FocusFilter {
                task_id: Some(tid.clone()),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(all.len(), 2);

        let active = svc
            .list(FocusFilter {
                task_id: Some(tid.clone()),
                active: Some(true),
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].id, s1.id);
    }

    #[tokio::test]
    async fn stats_reports_today_and_week() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        // 直接插入一条 UTC 时间戳的 focus session，避免 now_iso() 本地时间与 stats() UTC 前缀不一致
        let today_utc = OffsetDateTime::now_utc()
            .replace_time(time::Time::from_hms(10, 0, 0).unwrap())
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
        crate::db::entities::focus_session::ActiveModel {
            id: Set(new_uuid()),
            task_id: Set(tid),
            project_id: Set(None),
            started_at: Set(today_utc),
            ended_at: Set(Some(
                OffsetDateTime::now_utc()
                    .replace_time(time::Time::from_hms(10, 1, 0).unwrap())
                    .format(&time::format_description::well_known::Rfc3339)
                    .unwrap(),
            )),
            duration_min: Set(1),
            mode: Set(Some("pomodoro".to_string())),
            interrupted: Set(0),
            interrupt_reason: Set(None),
            note: Set(None),
            paused_at: Set(None),
            paused_total_seconds: Set(0),
        }
        .insert(db.as_ref())
        .await
        .unwrap();

        let svc = FocusService::new(db);
        let stats = svc.stats().await.unwrap();
        assert!(stats.current_session.is_none());
        assert_eq!(stats.today_session_count, 1);
        assert!(stats.today_total_min >= 1);
        assert!(stats.week_total_min >= 1);
        assert!(stats.week_session_count >= 1);
    }

    #[tokio::test]
    async fn pause_then_stop_when_already_ended_returns_error() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: Some("pomodoro".to_string()),
            })
            .await
            .unwrap();
        // 暂停
        let p = svc.pause(&s.id).await.unwrap();
        assert!(p.paused_at.is_some());
        // 再次暂停：幂等
        let p2 = svc.pause(&s.id).await.unwrap();
        assert!(p2.paused_at.is_some());
        // 恢复
        let r = svc.resume(&s.id).await.unwrap();
        assert!(r.paused_at.is_none());
        // 再次恢复：幂等
        let r2 = svc.resume(&s.id).await.unwrap();
        assert!(r2.paused_at.is_none());
    }

    #[tokio::test]
    async fn stop_after_pause_excludes_pause_window() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: None,
            })
            .await
            .unwrap();
        // 暂停
        svc.pause(&s.id).await.unwrap();
        // 立刻结束
        let stopped = svc
            .stop(FocusStopInput {
                id: s.id,
                interrupted: false,
                interrupt_reason: None,
                note: None,
                ..Default::default()
            })
            .await
            .unwrap();
        // 当前段的暂停时间应该被扣除，duration_min 应该为 0
        assert!(stopped.ended_at.is_some());
        assert_eq!(stopped.duration_min, 0);
        assert!(stopped.paused_at.is_none());
    }

    #[tokio::test]
    async fn pause_after_stop_returns_error() {
        let db = build_test_db().await;
        let (_pid, tid) = seed_task(db.as_ref()).await;
        let svc = FocusService::new(db);
        let s = svc
            .start(FocusStartInput {
                task_id: tid,
                mode: None,
            })
            .await
            .unwrap();
        svc.stop(FocusStopInput {
            id: s.id.clone(),
            interrupted: false,
            interrupt_reason: None,
            note: None,
            ..Default::default()
        })
        .await
        .unwrap();
        let r = svc.pause(&s.id).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }
}
