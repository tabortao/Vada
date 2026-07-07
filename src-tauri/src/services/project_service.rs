//! 项目服务

use std::sync::Arc;

use crate::db::models::project::{Project, ProjectInput, ProjectProgress};
use crate::db::DbPool;
use crate::utils::id::{new_uuid, now_iso};

pub struct ProjectService {
    db: Arc<DbPool>,
}

impl ProjectService {
    pub fn new(db: Arc<DbPool>) -> Self {
        Self { db }
    }

    pub fn list(&self, include_archived: bool) -> crate::utils::error::CmdResult<Vec<Project>> {
        let conn = self.db.get()?;
        let sql = if include_archived {
            "SELECT id, name, code, type, phase, client, start_date, end_date, status, archived_at, created_at, updated_at, notes, folder_path, color
             FROM projects ORDER BY status ASC, updated_at DESC"
        } else {
            "SELECT id, name, code, type, phase, client, start_date, end_date, status, archived_at, created_at, updated_at, notes, folder_path, color
             FROM projects WHERE status = 'active' ORDER BY updated_at DESC"
        };
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], row_to_project)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn get(&self, id: &str) -> crate::utils::error::CmdResult<Project> {
        let conn = self.db.get()?;
        let p = conn.query_row(
            "SELECT id, name, code, type, phase, client, start_date, end_date, status, archived_at, created_at, updated_at, notes, folder_path, color
             FROM projects WHERE id = ?1",
            [id],
            row_to_project,
        )?;
        Ok(p)
    }

    pub fn create(
        &self,
        input: ProjectInput,
        data_dir: &std::path::Path,
    ) -> crate::utils::error::CmdResult<Project> {
        let now = now_iso();
        let id = new_uuid();
        // 计算项目文件夹路径
        let folder_name = sanitize_folder_name(&input.name);
        let folder_path = data_dir.join(&folder_name);
        std::fs::create_dir_all(&folder_path).ok();

        let conn = self.db.get()?;
        conn.execute(
            "INSERT INTO projects (id, name, code, type, phase, client, start_date, end_date, status, created_at, updated_at, notes, folder_path, color)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'active', ?9, ?9, ?10, ?11, ?12)",
            rusqlite::params![
                id,
                input.name,
                input.code,
                input.project_type,
                input.phase,
                input.client,
                input.start_date,
                input.end_date,
                now,
                input.notes,
                folder_path.to_string_lossy().to_string(),
                input.color,
            ],
        )?;
        drop(conn);

        // 创建标准子目录
        for sub in ["资料", "任务附件", "周报", "月报"] {
            let _ = std::fs::create_dir_all(folder_path.join(sub));
        }

        self.get(&id)
    }

    pub fn update(
        &self,
        id: &str,
        input: ProjectInput,
    ) -> crate::utils::error::CmdResult<Project> {
        let now = now_iso();
        let conn = self.db.get()?;
        let affected = conn.execute(
            "UPDATE projects SET name=?1, code=?2, type=?3, phase=?4, client=?5, start_date=?6, end_date=?7, notes=?8, color=?9, updated_at=?10
             WHERE id=?11",
            rusqlite::params![
                input.name,
                input.code,
                input.project_type,
                input.phase,
                input.client,
                input.start_date,
                input.end_date,
                input.notes,
                input.color,
                now,
                id,
            ],
        )?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("项目不存在: {id}")));
        }
        drop(conn);
        self.get(id)
    }

    pub fn archive(&self, id: &str, archived: bool) -> crate::utils::error::CmdResult<Project> {
        let now = now_iso();
        let conn = self.db.get()?;
        let status = if archived { "archived" } else { "active" };
        let archived_at = if archived { Some(now.clone()) } else { None };
        let affected = conn.execute(
            "UPDATE projects SET status=?1, archived_at=?2, updated_at=?3 WHERE id=?4",
            rusqlite::params![status, archived_at, now, id],
        )?;
        if affected == 0 {
            return Err(crate::utils::error::AppError::NotFound(format!("项目不存在: {id}")));
        }
        drop(conn);
        self.get(id)
    }

    pub fn delete(&self, id: &str, delete_folder: bool) -> crate::utils::error::CmdResult<()> {
        let project = self.get(id)?;
        let conn = self.db.get()?;
        conn.execute("DELETE FROM projects WHERE id=?1", [id])?;
        drop(conn);
        if delete_folder {
            let _ = std::fs::remove_dir_all(&project.folder_path);
        }
        Ok(())
    }

    pub fn progress(&self, project_id: &str) -> crate::utils::error::CmdResult<ProjectProgress> {
        let conn = self.db.get()?;
        let row = conn.query_row(
            "SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status IN ('todo','doing') AND due_date IS NOT NULL AND due_date < ?1 THEN 1 ELSE 0 END) AS overdue,
                SUM(CASE WHEN status='doing' THEN 1 ELSE 0 END) AS in_progress
             FROM tasks WHERE project_id=?2",
            rusqlite::params![now_iso(), project_id],
            |r| {
                let total: i64 = r.get(0).unwrap_or(0);
                let completed: i64 = r.get(1).unwrap_or(0);
                let overdue: i64 = r.get(2).unwrap_or(0);
                let in_progress: i64 = r.get(3).unwrap_or(0);
                let rate = if total == 0 { 0.0 } else { (completed as f64) * 100.0 / (total as f64) };
                Ok(ProjectProgress {
                    project_id: project_id.to_string(),
                    total,
                    completed,
                    overdue,
                    in_progress,
                    completion_rate: (rate * 10.0).round() / 10.0,
                })
            },
        )?;
        Ok(row)
    }
}

fn row_to_project(r: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: r.get(0)?,
        name: r.get(1)?,
        code: r.get(2)?,
        project_type: r.get(3)?,
        phase: r.get(4)?,
        client: r.get(5)?,
        start_date: r.get(6)?,
        end_date: r.get(7)?,
        status: r.get(8)?,
        archived_at: r.get(9)?,
        created_at: r.get(10)?,
        updated_at: r.get(11)?,
        notes: r.get(12)?,
        folder_path: r.get(13)?,
        color: r.get(14)?,
    })
}

fn sanitize_folder_name(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .to_string()
}
