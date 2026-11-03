//! 工作台统计服务（SeaORM 异步版本）
//!
//! 替换原 `rusqlite` 实现，复杂聚合仍用自定义 SQL 表达。
//! 关键 SQL 注入：项目 ID / 时间参数都已转义。

use std::sync::Arc;

use sea_orm::{
    ConnectionTrait, DatabaseConnection, DbBackend, QueryResult, Statement,
};

use crate::db::models::common::{
    ActivityItem, DashboardStats, ProjectProgressInfo, ProjectSummary, TaskListItem,
};
use crate::utils::error::CmdResult;
use crate::utils::id::now_iso;

/// 工作台统计服务
#[derive(Clone)]
pub struct DashboardService {
    db: Arc<DatabaseConnection>,
}

impl DashboardService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    /// 工作台统计
    pub async fn stats(&self) -> CmdResult<DashboardStats> {
        let now = now_iso();

        // 1) 进行中项目数
        let active_projects = scalar_count(
            &self.db,
            "SELECT COUNT(*) FROM projects WHERE status='active'",
        )
        .await?;

        // 2) 今日待办 / 今日已完成
        // T-1071 v2.6.20：用 task_statuses.kind 替换硬编码 status 列表
        //   - 今日待办：kind = 'active' 的任务
        //   - 今日已完成：kind = 'completed' 且 completed_at 是今天
        let (today_todo, today_done) = scalar_two(
            &self.db,
            "SELECT \
                 SUM(CASE WHEN ts.kind = 'active' THEN 1 ELSE 0 END), \
                 SUM(CASE WHEN ts.kind = 'completed' AND date(t.completed_at)=date('now','localtime') THEN 1 ELSE 0 END) \
             FROM tasks t \
             JOIN task_statuses ts ON ts.value = t.status \
             WHERE t.deleted_at IS NULL",
        )
        .await?;

        // 3) 逾期任务（active 类 + due_date 已过）
        let overdue_tasks = scalar_count(
            &self.db,
            &format!(
                "SELECT COUNT(*) FROM tasks t \
                 JOIN task_statuses ts ON ts.value = t.status \
                 WHERE ts.kind = 'active' AND t.due_date IS NOT NULL AND t.due_date < '{now}' \
                 AND t.deleted_at IS NULL",
                now = now.replace('\'', "''")
            ),
        )
        .await?;

        // 4) 本周完成
        let week_done = scalar_count(
            &self.db,
            "SELECT COUNT(*) FROM tasks t \
             JOIN task_statuses ts ON ts.value = t.status \
             WHERE ts.kind = 'completed' AND t.completed_at >= date('now','localtime','-7 days') \
             AND t.deleted_at IS NULL",
        )
        .await?;

        // 5) 项目总览（最多 6 个）
        let project_summaries = self.project_summaries(&now).await?;

        // 6) 今日待办列表
        let today_todo_list = self.today_todo_list().await?;

        // 7) 最近动态
        let recent_activities = self.recent_activities().await?;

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

    async fn project_summaries(&self, now: &str) -> CmdResult<Vec<ProjectSummary>> {
        let sql = format!(
            "SELECT p.id, p.name, p.phase, p.type, p.end_date, \
                    COUNT(t.id) AS total, \
                    SUM(CASE WHEN ts.kind = 'completed' THEN 1 ELSE 0 END) AS completed, \
                    SUM(CASE WHEN ts.kind = 'active' AND t.due_date IS NOT NULL AND t.due_date < '{now}' THEN 1 ELSE 0 END) AS overdue, \
                    SUM(CASE WHEN ts.kind = 'active' AND date(t.due_date)=date('now','localtime') THEN 1 ELSE 0 END) AS week_tasks \
             FROM projects p \
             LEFT JOIN tasks t ON t.project_id = p.id AND t.deleted_at IS NULL \
             LEFT JOIN task_statuses ts ON ts.value = t.status \
             WHERE p.status='active' \
             GROUP BY p.id \
             ORDER BY p.updated_at DESC \
             LIMIT 6",
            now = now.replace('\'', "''")
        );
        let stmt = Statement::from_string(DbBackend::Sqlite, sql);
        let rows = self.db.query_all(stmt).await?;
        let mut out = Vec::with_capacity(rows.len());
        for r in rows {
            out.push(parse_project_summary(&r)?);
        }
        Ok(out)
    }

    async fn today_todo_list(&self) -> CmdResult<Vec<TaskListItem>> {
        let sql = "SELECT t.id, t.title, t.project_id, p.name, t.due_date, t.priority, t.status \
                   FROM tasks t \
                   LEFT JOIN projects p ON p.id = t.project_id \
                   JOIN task_statuses ts ON ts.value = t.status \
                   WHERE ts.kind = 'active' AND t.deleted_at IS NULL \
                   ORDER BY (t.due_date IS NULL) ASC, t.due_date ASC, t.priority ASC \
                   LIMIT 8";
        let stmt = Statement::from_string(DbBackend::Sqlite, sql);
        let rows = self.db.query_all(stmt).await?;
        let mut out = Vec::with_capacity(rows.len());
        for r in rows {
            out.push(TaskListItem {
                id: r.try_get_by::<String, _>("id").unwrap_or_default(),
                title: r.try_get_by::<String, _>("title").unwrap_or_default(),
                project_id: r.try_get_by::<Option<String>, _>("project_id").ok().flatten(),
                project_name: r.try_get_by::<Option<String>, _>("name").ok().flatten(),
                due_date: r.try_get_by::<Option<String>, _>("due_date").ok().flatten(),
                priority: r.try_get_by::<i32, _>("priority").unwrap_or(2),
                status: r.try_get_by::<String, _>("status").unwrap_or_default(),
            });
        }
        Ok(out)
    }

    async fn recent_activities(&self) -> CmdResult<Vec<ActivityItem>> {
        let sql = "SELECT t.id, t.title, t.project_id, p.name, t.status, t.updated_at, ts.kind \
                   FROM tasks t \
                   LEFT JOIN projects p ON p.id = t.project_id \
                   JOIN task_statuses ts ON ts.value = t.status \
                   WHERE t.deleted_at IS NULL \
                   ORDER BY t.updated_at DESC \
                   LIMIT 10";
        let stmt = Statement::from_string(DbBackend::Sqlite, sql);
        let rows = self.db.query_all(stmt).await?;
        let mut out = Vec::with_capacity(rows.len());
        for r in rows {
            let kind_str: String = r.try_get_by("kind").unwrap_or_default();
            let kind = match kind_str.as_str() {
                "completed" => "task_completed",
                "active" => "task_updated",
                _ => "task_created",
            };
            out.push(ActivityItem {
                id: r.try_get_by::<String, _>("id").unwrap_or_default(),
                title: r.try_get_by::<String, _>("title").unwrap_or_default(),
                project_id: r.try_get_by::<Option<String>, _>("project_id").ok().flatten(),
                project_name: r.try_get_by::<Option<String>, _>("name").ok().flatten(),
                kind: kind.to_string(),
                at: r.try_get_by::<String, _>("updated_at").unwrap_or_default(),
            });
        }
        Ok(out)
    }
}

fn parse_project_summary(r: &QueryResult) -> CmdResult<ProjectSummary> {
    let total = r
        .try_get_by::<Option<i64>, _>("total")
        .ok()
        .flatten()
        .unwrap_or(0);
    let completed = r
        .try_get_by::<Option<i64>, _>("completed")
        .ok()
        .flatten()
        .unwrap_or(0);
    let overdue = r
        .try_get_by::<Option<i64>, _>("overdue")
        .ok()
        .flatten()
        .unwrap_or(0);
    let week_tasks = r
        .try_get_by::<Option<i64>, _>("week_tasks")
        .ok()
        .flatten()
        .unwrap_or(0);
    let rate = if total == 0 {
        0.0
    } else {
        (completed as f64) * 100.0 / (total as f64)
    };
    Ok(ProjectSummary {
        id: r.try_get_by::<String, _>("id").unwrap_or_default(),
        name: r.try_get_by::<String, _>("name").unwrap_or_default(),
        phase: r.try_get_by::<String, _>("phase").unwrap_or_default(),
        project_type: r.try_get_by::<String, _>("type").unwrap_or_default(),
        end_date: r.try_get_by::<Option<String>, _>("end_date").ok().flatten(),
        todo_count: total - completed,
        overdue_count: overdue,
        week_task_count: week_tasks,
        progress: ProjectProgressInfo {
            total,
            completed,
            completion_rate: (rate * 10.0).round() / 10.0,
        },
    })
}

async fn scalar_count(db: &DatabaseConnection, sql: &str) -> CmdResult<i64> {
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| crate::utils::error::AppError::Other("scalar count: no row".into()))?;
    Ok(row
        .try_get_by::<i64, _>(0)
        .or_else(|_| row.try_get_by::<Option<i64>, _>(0).and_then(|o| {
            o.ok_or_else(|| sea_orm::DbErr::Custom("null count".into()))
        }))
        .unwrap_or(0))
}

async fn scalar_two(db: &DatabaseConnection, sql: &str) -> CmdResult<(i64, i64)> {
    let stmt = Statement::from_string(DbBackend::Sqlite, sql.to_string());
    let row = db
        .query_one(stmt)
        .await?
        .ok_or_else(|| crate::utils::error::AppError::Other("scalar two: no row".into()))?;
    let a = row
        .try_get_by::<Option<i64>, _>(0)
        .ok()
        .flatten()
        .unwrap_or(0);
    let b = row
        .try_get_by::<Option<i64>, _>(1)
        .ok()
        .flatten()
        .unwrap_or(0);
    Ok((a, b))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::entities::{project, task, task_status};
    use sea_orm::{ActiveModelTrait, DbBackend, Schema, Set};
    use sea_orm::ConnectionTrait;

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        // v2.6.22 修复：补建 task_statuses 表（dashboard SQL 需 JOIN ts.kind 分类 active/completed/cancelled）
        for stmt in [
            schema.create_table_from_entity(project::Entity),
            schema.create_table_from_entity(task::Entity),
            schema.create_table_from_entity(task_status::Entity),
        ] {
            db.execute(backend.build(&stmt)).await.unwrap();
        }
        // v2.7.9 修复：补建 5 个默认状态（v2.6.20 task_statuses 字典化后必须存在）
        // 之前测试缺这步 → SQL JOIN ts 过滤掉 "todo" / "doing"，断言 today_todo=2 实际得 0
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

    fn project_active(name: &str) -> project::ActiveModel {
        let now = now_iso();
        project::ActiveModel {
            id: Set(new_uuid()),
            name: Set(name.to_string()),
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
            folder_path: Set(std::env::temp_dir().to_string_lossy().to_string()),
            color: Set(None),
            thumbnail_path: Set(None),
            // v2.25.0：手动排序
            sort_order: Set(0),
        }
    }

    fn task_with_status(project_id: &str, title: &str, status: &str) -> task::ActiveModel {
        let now = now_iso();
        task::ActiveModel {
            id: Set(new_uuid()),
            project_id: Set(Some(project_id.to_string())),
            title: Set(title.to_string()),
            description: Set(None),
            priority: Set(2),
            status: Set(status.to_string()),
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
    }

    fn new_uuid() -> String {
        crate::utils::id::new_uuid()
    }

    #[tokio::test]
    async fn stats_empty_db_returns_zero() {
        let db = build_test_db().await;
        let svc = DashboardService::new(db);
        let s = svc.stats().await.unwrap();
        assert_eq!(s.active_projects, 0);
        assert_eq!(s.today_todo, 0);
        assert_eq!(s.today_done, 0);
        assert_eq!(s.overdue_tasks, 0);
        assert_eq!(s.week_done, 0);
        assert!(s.project_summaries.is_empty());
        assert!(s.today_todo_list.is_empty());
        assert!(s.recent_activities.is_empty());
    }

    #[tokio::test]
    async fn stats_with_projects_and_tasks() {
        let db = build_test_db().await;
        // 1 active project
        let p = project_active("P1").insert(db.as_ref()).await.unwrap();
        // 1 archived project
        let mut archived = project_active("P-archived");
        archived.status = Set("archived".to_string());
        let _ = archived.insert(db.as_ref()).await.unwrap();
        // 3 tasks: 2 active(short_term) + 1 done
        // v2.7.9 修复：用 short_term 替代 "todo"（v2.6.20 task_statuses 字典化后 "todo" 不再是有效状态）
        let t1 = task_with_status(&p.id, "A", "short_term")
            .insert(db.as_ref())
            .await
            .unwrap();
        let _ = task_with_status(&p.id, "B", "doing")
            .insert(db.as_ref())
            .await
            .unwrap();
        let _ = task_with_status(&p.id, "C", "done")
            .insert(db.as_ref())
            .await
            .unwrap();

        let svc = DashboardService::new(db);
        let s = svc.stats().await.unwrap();
        // 1 个 active project（archived 不计）
        assert_eq!(s.active_projects, 1);
        // short_term + doing = 2（kind=active 的任务）
        assert_eq!(s.today_todo, 2);
        // today_todo_list 最多 8 条：应包含 2 条
        assert_eq!(s.today_todo_list.len(), 2);
        // project_summaries 包含 1 个项目
        assert_eq!(s.project_summaries.len(), 1);
        let summary = &s.project_summaries[0];
        assert_eq!(summary.id, p.id);
        assert_eq!(summary.name, "P1");
        assert_eq!(summary.progress.total, 3);
        // task_ids [t1, ...] 用于不变量验证
        let _ = t1.id;
    }
}
