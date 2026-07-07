//! 工作台统计服务

use std::sync::Arc;

use crate::db::models::common::{
    ActivityItem, DashboardStats, ProjectProgressInfo, ProjectSummary, TaskListItem,
};
use crate::db::DbPool;
use crate::utils::id::now_iso;

pub struct DashboardService {
    db: Arc<DbPool>,
}

impl DashboardService {
    pub fn new(db: Arc<DbPool>) -> Self {
        Self { db }
    }

    pub fn stats(&self) -> crate::utils::error::CmdResult<DashboardStats> {
        let conn = self.db.get()?;
        let now = now_iso();

        // 1) 进行中项目
        let active_projects: i64 = conn.query_row(
            "SELECT COUNT(*) FROM projects WHERE status='active'",
            [],
            |r| r.get(0),
        )?;

        // 2) 今日待办（截止日期 = 今天 OR created_at = 今天 且 status=todo）
        let today = today_prefix();
        let (today_todo, today_done): (i64, i64) = conn.query_row(
            "SELECT
                SUM(CASE WHEN status IN ('todo','doing') THEN 1 ELSE 0 END),
                SUM(CASE WHEN status='done' AND date(completed_at)=date('now','localtime') THEN 1 ELSE 0 END)
             FROM tasks",
            [],
            |r| Ok((r.get::<_, Option<i64>>(0)?.unwrap_or(0), r.get::<_, Option<i64>>(1)?.unwrap_or(0))),
        )?;

        // 3) 逾期任务
        let overdue_tasks: i64 = conn.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE status IN ('todo','doing')
               AND due_date IS NOT NULL
               AND due_date < ?1",
            [&now],
            |r| r.get(0),
        )?;

        // 4) 本周完成
        let week_done: i64 = conn.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE status='done'
               AND completed_at >= date('now','localtime','-7 days')",
            [],
            |r| r.get(0),
        )?;

        // 5) 项目总览（最多 6 个进行中项目）
        let mut stmt = conn.prepare(
            "SELECT p.id, p.name, p.phase, p.type, p.end_date,
                    COUNT(t.id) AS total,
                    SUM(CASE WHEN t.status='done' THEN 1 ELSE 0 END) AS completed,
                    SUM(CASE WHEN t.status IN ('todo','doing') AND t.due_date IS NOT NULL AND t.due_date < ?1 THEN 1 ELSE 0 END) AS overdue,
                    SUM(CASE WHEN t.status IN ('todo','doing') AND date(t.due_date)=date('now','localtime') THEN 1 ELSE 0 END) AS week_tasks
             FROM projects p
             LEFT JOIN tasks t ON t.project_id = p.id
             WHERE p.status='active'
             GROUP BY p.id
             ORDER BY p.updated_at DESC
             LIMIT 6",
        )?;
        let project_summaries: Vec<ProjectSummary> = stmt
            .query_map([&now], |r| {
                let total: i64 = r.get::<_, Option<i64>>(5)?.unwrap_or(0);
                let completed: i64 = r.get::<_, Option<i64>>(6)?.unwrap_or(0);
                let overdue: i64 = r.get::<_, Option<i64>>(7)?.unwrap_or(0);
                let week_tasks: i64 = r.get::<_, Option<i64>>(8)?.unwrap_or(0);
                let rate = if total == 0 { 0.0 } else { (completed as f64) * 100.0 / (total as f64) };
                Ok(ProjectSummary {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    phase: r.get(2)?,
                    project_type: r.get(3)?,
                    end_date: r.get(4)?,
                    todo_count: total - completed,
                    overdue_count: overdue,
                    week_task_count: week_tasks,
                    progress: ProjectProgressInfo {
                        total,
                        completed,
                        completion_rate: (rate * 10.0).round() / 10.0,
                    },
                })
            })?
            .filter_map(|r| r.ok())
            .collect();

        // 6) 今日待办列表
        let mut stmt = conn.prepare(
            "SELECT t.id, t.title, t.project_id, p.name, t.due_date, t.priority, t.status
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             WHERE t.status IN ('todo','doing')
             ORDER BY (t.due_date IS NULL) ASC, t.due_date ASC, t.priority ASC
             LIMIT 8",
        )?;
        let today_todo_list: Vec<TaskListItem> = stmt
            .query_map([], |r| {
                Ok(TaskListItem {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    project_id: r.get(2)?,
                    project_name: r.get(3)?,
                    due_date: r.get(4)?,
                    priority: r.get(5)?,
                    status: r.get(6)?,
                })
            })?
            .filter_map(|r| r.ok())
            .collect();
        let _ = today; // 占位以避免未使用告警

        // 7) 最近动态：取最近更新的 10 条任务
        let mut stmt = conn.prepare(
            "SELECT t.id, t.title, t.project_id, p.name, t.status, t.updated_at
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             ORDER BY t.updated_at DESC
             LIMIT 10",
        )?;
        let recent_activities: Vec<ActivityItem> = stmt
            .query_map([], |r| {
                let status: String = r.get(4)?;
                let kind = match status.as_str() {
                    "done" => "task_completed",
                    "doing" => "task_updated",
                    _ => "task_created",
                };
                Ok(ActivityItem {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    project_id: r.get(2)?,
                    project_name: r.get(3)?,
                    kind: kind.to_string(),
                    at: r.get(5)?,
                })
            })?
            .filter_map(|r| r.ok())
            .collect();

        Ok(DashboardStats {
            active_projects,
            today_todo,
            today_done,
            overdue_tasks,
            week_done,
            project_summaries,
            today_todo_list,
            recent_activities,
        })
    }
}

fn today_prefix() -> String {
    use time::OffsetDateTime;
    let now = OffsetDateTime::now_utc();
    format!(
        "{:04}-{:02}-{:02}",
        now.year(),
        u8::from(now.month()),
        now.day()
    )
}
