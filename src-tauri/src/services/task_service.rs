//! 任务服务

use std::sync::Arc;

use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate};
use crate::db::DbPool;
use crate::utils::id::{new_uuid, now_iso};

pub struct TaskService {
    db: Arc<DbPool>,
}

impl TaskService {
    pub fn new(db: Arc<DbPool>) -> Self {
        Self { db }
    }

    pub fn list(&self, filter: TaskFilter) -> crate::utils::error::CmdResult<Vec<Task>> {
        let conn = self.db.get()?;
        let (where_sql, params) = build_where(&filter);

        let sql = format!(
            "SELECT id, project_id, title, description, priority, status, due_date, started_at, completed_at,
                    estimated_minutes, actual_minutes, is_favorite, inbox, created_at, updated_at
             FROM tasks
             WHERE {}
             ORDER BY status ASC, priority ASC, due_date ASC, created_at DESC",
            where_sql
        );

        let mut stmt = conn.prepare(&sql)?;
        let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
        let rows = stmt.query_map(param_refs.as_slice(), row_to_task)?;

        let mut out = Vec::new();
        for r in rows {
            let t = r?;
            let tags = self.tags_of(&t.id)?;
            let mut t = t;
            t.tag_ids = tags;
            out.push(t);
        }
        Ok(out)
    }

    pub fn get(&self, id: &str) -> crate::utils::error::CmdResult<Task> {
        let conn = self.db.get()?;
        let t = conn.query_row(
            "SELECT id, project_id, title, description, priority, status, due_date, started_at, completed_at,
                    estimated_minutes, actual_minutes, is_favorite, inbox, created_at, updated_at
             FROM tasks WHERE id=?1",
            [id],
            row_to_task,
        )?;
        let tags = self.tags_of(&t.id)?;
        Ok(Task { tag_ids: tags, ..t })
    }

    pub fn create(&self, input: TaskInput) -> crate::utils::error::CmdResult<Task> {
        let now = now_iso();
        let id = new_uuid();
        let inbox = if input.project_id.is_none() { 1 } else { input.inbox as i32 };

        let conn = self.db.get()?;
        conn.execute(
            "INSERT INTO tasks (id, project_id, title, description, priority, status, due_date, estimated_minutes, is_favorite, inbox, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'todo', ?6, ?7, ?8, ?9, ?10, ?10)",
            rusqlite::params![
                id,
                input.project_id,
                input.title,
                input.description,
                input.priority,
                input.due_date,
                input.estimated_minutes,
                input.is_favorite as i32,
                inbox,
                now,
            ],
        )?;

        // 关联标签
        for tag_id in &input.tag_ids {
            conn.execute(
                "INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?1, ?2)",
                rusqlite::params![id, tag_id],
            )?;
        }

        drop(conn);
        self.get(&id)
    }

    pub fn update(&self, id: &str, input: TaskUpdate) -> crate::utils::error::CmdResult<Task> {
        let now = now_iso();
        let conn = self.db.get()?;
        let existing = self.get(id)?;

        let title = input.title.unwrap_or(existing.title);
        let project_id = input.project_id.or(existing.project_id);
        let description = input.description.or(existing.description);
        let priority = input.priority.unwrap_or(existing.priority);
        let status = input.status.unwrap_or(existing.status);
        let due_date = input.due_date.or(existing.due_date);
        let estimated = input.estimated_minutes.or(existing.estimated_minutes);
        let favorite = input.is_favorite.unwrap_or(existing.is_favorite) as i32;
        let inbox = if input.inbox.is_some() {
            input.inbox.unwrap() as i32
        } else if project_id.is_none() {
            1
        } else {
            existing.inbox as i32
        };

        let affected = conn.execute(
            "UPDATE tasks SET title=?1, project_id=?2, description=?3, priority=?4, status=?5, due_date=?6,
                estimated_minutes=?7, is_favorite=?8, inbox=?9, updated_at=?10
             WHERE id=?11",
            rusqlite::params![
                title,
                project_id,
                description,
                priority,
                status,
                due_date,
                estimated,
                favorite,
                inbox,
                now,
                id,
            ],
        )?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("任务不存在: {id}")));
        }

        // 同步标签
        if let Some(tag_ids) = input.tag_ids {
            conn.execute("DELETE FROM task_tags WHERE task_id=?1", [id])?;
            for tag_id in &tag_ids {
                conn.execute(
                    "INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?1, ?2)",
                    rusqlite::params![id, tag_id],
                )?;
            }
        }

        drop(conn);
        self.get(id)
    }

    pub fn complete(&self, id: &str, completed: bool) -> crate::utils::error::CmdResult<Task> {
        let now = now_iso();
        let conn = self.db.get()?;
        let (status, completed_at) = if completed {
            ("done", Some(now.clone()))
        } else {
            ("todo", None::<String>)
        };
        let affected = conn.execute(
            "UPDATE tasks SET status=?1, completed_at=?2, updated_at=?3 WHERE id=?4",
            rusqlite::params![status, completed_at, now, id],
        )?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("任务不存在: {id}")));
        }
        drop(conn);
        self.get(id)
    }

    pub fn move_to_project(
        &self,
        id: &str,
        project_id: Option<String>,
    ) -> crate::utils::error::CmdResult<Task> {
        let inbox = project_id.is_none();
        self.update(
            id,
            TaskUpdate {
                project_id,
                inbox: Some(inbox),
                ..Default::default()
            },
        )
    }

    pub fn delete(&self, id: &str) -> crate::utils::error::CmdResult<()> {
        let conn = self.db.get()?;
        let affected = conn.execute("DELETE FROM tasks WHERE id=?1", [id])?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("任务不存在: {id}")));
        }
        Ok(())
    }

    fn tags_of(&self, task_id: &str) -> crate::utils::error::CmdResult<Vec<String>> {
        let conn = self.db.get()?;
        let mut stmt = conn.prepare("SELECT tag_id FROM task_tags WHERE task_id=?1 ORDER BY tag_id")?;
        let rows = stmt.query_map([task_id], |r| r.get::<_, String>(0))?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }
}

fn build_where(f: &TaskFilter) -> (String, Vec<Box<dyn rusqlite::ToSql>>) {
    let mut clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(pid) = &f.project_id {
        clauses.push("project_id = ?".to_string());
        params.push(Box::new(pid.clone()));
    }
    if let Some(s) = &f.status {
        clauses.push("status = ?".to_string());
        params.push(Box::new(s.clone()));
    }
    if let Some(p) = f.priority {
        clauses.push("priority = ?".to_string());
        params.push(Box::new(p));
    }
    if let Some(b) = f.inbox {
        clauses.push("inbox = ?".to_string());
        params.push(Box::new(if b { 1 } else { 0 }));
    }
    if let Some(t) = &f.search {
        clauses.push("title LIKE ?".to_string());
        params.push(Box::new(format!("%{t}%")));
    }
    if let Some(tid) = &f.tag_id {
        clauses.push("id IN (SELECT task_id FROM task_tags WHERE tag_id = ?)".to_string());
        params.push(Box::new(tid.clone()));
    }
    if let Some(d) = &f.due_before {
        clauses.push("(due_date IS NOT NULL AND due_date <= ?)".to_string());
        params.push(Box::new(d.clone()));
    }
    if let Some(d) = &f.due_after {
        clauses.push("(due_date IS NOT NULL AND due_date >= ?)".to_string());
        params.push(Box::new(d.clone()));
    }

    if clauses.is_empty() {
        ("1=1".to_string(), params)
    } else {
        (clauses.join(" AND "), params)
    }
}

fn row_to_task(r: &rusqlite::Row<'_>) -> rusqlite::Result<Task> {
    Ok(Task {
        id: r.get(0)?,
        project_id: r.get(1)?,
        title: r.get(2)?,
        description: r.get(3)?,
        priority: r.get(4)?,
        status: r.get(5)?,
        due_date: r.get(6)?,
        started_at: r.get(7)?,
        completed_at: r.get(8)?,
        estimated_minutes: r.get(9)?,
        actual_minutes: r.get(10)?,
        is_favorite: {
            let v: i32 = r.get(11)?;
            v != 0
        },
        inbox: {
            let v: i32 = r.get(12)?;
            v != 0
        },
        created_at: r.get(13)?,
        updated_at: r.get(14)?,
        tag_ids: vec![],
    })
}
